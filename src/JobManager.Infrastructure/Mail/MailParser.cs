using System.Globalization;
using System.Net;
using System.Text.RegularExpressions;
using JobManager.Domain.Mail;
using JobManager.Domain.SeedWork;
using MsgReader.Mime.Header;
using MsgReader.Outlook;

namespace JobManager.Infrastructure.Mail;

internal sealed partial class MailParser : IMailFileReader
{
    private const string NotAMail = "The file is not a mail in .msg or .eml format.";

    private const string MessageClassProperty = "001A";

    // BodyText of MsgReader joins the lines of this body with the line ending
    // of the system, so it is read as the mail stores it.
    private const string BodyProperty = "1000";

    // The two types whose signed content MsgReader reads into BodyText, with
    // the line endings of the mail.
    private static readonly MessageType[] _signedTypes =
        [MessageType.EmailEncryptedAndMaybeSigned, MessageType.EmailClearSigned];

    private static readonly string[] _messageClassPrefixes = ["IPM.", "REPORT.IPM."];

    // With a data folder of up to about 55 characters, the path of a mail copy
    // stays under the 260 characters that older Windows programs allow.
    private const int MaxFileNameLength = 120;

    // Outlook bodies use old code pages such as Windows-1252, which .NET knows
    // only after this.
    static MailParser() => System.Text.Encoding.RegisterProvider(System.Text.CodePagesEncodingProvider.Instance);

    public ParsedMail Read(byte[] data, string fileName, DateTimeOffset importedAt)
    {
        bool isMsg = IsCompoundFile(data);
        MailContent content = ReadWithLibrary(() => isMsg ? ReadMsg(data) : ReadEml(data));
        string? html = Clean(content.BodyHtml);
        return new ParsedMail
        {
            Subject = Clean(content.Subject) ?? "(no subject)",
            From = Clean(content.FromAddress),
            FromName = Clean(content.FromName),
            To = Clean(content.To),
            Cc = Clean(content.Cc),
            Date = (content.SentOn ?? importedAt).ToUniversalTime(),
            MessageId = Clean(content.MessageId),
            BodyText = Clean(content.BodyText) ?? HtmlToText(html),
            BodyHtml = html,
            AttachmentNames = [.. content.AttachmentNames],
            FileName = EnsureExtension(fileName, isMsg ? ".msg" : ".eml"),
            ContentType = isMsg ? MailContentTypes.Msg : MailContentTypes.Eml,
            Original = data,
        };
    }

    // MsgReader throws many exception types for a damaged file, and each of
    // them means that the file is not a readable mail.
    // Only the reads of the library run in here, with the copying of their
    // values.
    private static MailContent ReadWithLibrary(Func<MailContent> read)
    {
        try
        {
            return read();
        }
        catch (Exception exception) when (exception is not MailFormatException)
        {
            throw new MailFormatException(NotAMail, exception);
        }
    }

    private static bool IsCompoundFile(byte[] data) =>
        data.Length > 8
            && data[0] == 0xD0
            && data[1] == 0xCF
            && data[2] == 0x11
            && data[3] == 0xE0;

    private static MailContent ReadMsg(byte[] data)
    {
        using var stream = new MemoryStream(data);
        using var message = new Storage.Message(stream, FileAccess.Read, false);
        if (!IsMessage(message.GetMapiProperty(MessageClassProperty) as string))
        {
            throw new MailFormatException(NotAMail);
        }

        var attachments = new List<string>();
        foreach (object? attachment in message.Attachments)
        {
            switch (attachment)
            {
                case Storage.Attachment file
                    when !file.IsInline
                        && !file.Hidden
                        && !string.IsNullOrEmpty(file.FileName):
                    attachments.Add(file.FileName);
                    break;
                case Storage.Message embedded:
                    string subject = string.IsNullOrWhiteSpace(embedded.Subject)
                        ? "message"
                        : embedded.Subject;
                    attachments.Add($"{subject}.msg");
                    break;
            }
        }

        return new MailContent(
            message.Subject,
            message.Sender?.Email,
            message.Sender?.DisplayName,
            message.GetEmailRecipients(RecipientType.To, false, false),
            message.GetEmailRecipients(RecipientType.Cc, false, false),
            message.SentOn ?? message.ReceivedOn,
            message.Id,
            _signedTypes.Contains(message.Type)
                ? message.BodyText
                : message.GetMapiProperty(BodyProperty) as string,
            message.BodyHtml,
            attachments);
    }

    // Old Word and Excel files are compound files too, but only an Outlook
    // item has one of these message classes.
    private static bool IsMessage(string? messageClass) =>
        messageClass is not null
            && _messageClassPrefixes.Any(prefix => messageClass.StartsWith(
                prefix,
                StringComparison.OrdinalIgnoreCase));

    private static MailContent ReadEml(byte[] data)
    {
        var message = new MsgReader.Mime.Message(data);
        MessageHeader headers = message.Headers ?? throw new MailFormatException(NotAMail);
        if (headers.From is null && headers.To.Count == 0 && string.IsNullOrWhiteSpace(headers.Subject))
        {
            throw new MailFormatException(NotAMail);
        }

        static string Join(IEnumerable<RfcMailAddress> addresses) =>
            string.Join(
                "; ",
                addresses.Select(a => string.IsNullOrWhiteSpace(a.DisplayName)
                ? a.Address
                : $"{a.DisplayName} <{a.Address}>"));

        return new MailContent(
            headers.Subject,
            headers.From?.Address,
            headers.From?.DisplayName,
            Join(headers.To),
            Join(headers.Cc),
            headers.DateSent == default ? null : headers.DateSent,
            headers.MessageId,
            message.TextBody?.GetBodyAsText(),
            message.HtmlBody?.GetBodyAsText(),
            [
                .. (message.Attachments ?? [])
                    .Where(
                        a => !a.IsInline && !string.IsNullOrEmpty(a.FileName))
                    .Select(a => a.FileName),
            ]);
    }

    private static string EnsureExtension(string fileName, string extension)
    {
        string name = MailFileName.Portable(fileName);
        if (name.Length > MaxFileNameLength)
        {
            int end = StringInfo
                .ParseCombiningCharacters(name)
                .Last(start => start <= MaxFileNameLength);
            name = name[..end];
        }

        return name.EndsWith(extension, StringComparison.OrdinalIgnoreCase)
            ? name
            : Path.GetFileNameWithoutExtension(name) + extension;
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    public static string? HtmlToText(string? html)
    {
        if (html is null)
        {
            return null;
        }

        string text = ScriptOrStyle().Replace(html, "");
        text = LineBreakTags().Replace(text, "\n");
        text = Tags().Replace(text, "");
        text = WebUtility.HtmlDecode(text);
        text = SpacesAndTabs().Replace(text, " ");
        text = string.Join('\n', text.Split('\n').Select(line => line.Trim()));
        text = ManyNewLines().Replace(text, "\n\n").Trim();
        return text.Length == 0 ? null : text;
    }

    // Linear in the length of the mail. With backtracking, each tag without its
    // end tag made the engine scan the rest of the body again.
    [GeneratedRegex(
        @"<script\b[^>]*>.*?</script>|<style\b[^>]*>.*?</style>"
            + @"|<head\b[^>]*>.*?</head>",
        RegexOptions.IgnoreCase
            | RegexOptions.Singleline
            | RegexOptions.NonBacktracking)]
    private static partial Regex ScriptOrStyle();

    [GeneratedRegex(@"<br\s*/?>|</(p|div|li|tr|h[1-6])>", RegexOptions.IgnoreCase)]
    private static partial Regex LineBreakTags();

    [GeneratedRegex(@"<[^>]+>")]
    private static partial Regex Tags();

    [GeneratedRegex(@"[^\S\n]+")]
    private static partial Regex SpacesAndTabs();

    [GeneratedRegex(@"\n{3,}")]
    private static partial Regex ManyNewLines();

    private sealed record MailContent(
        string? Subject,
        string? FromAddress,
        string? FromName,
        string? To,
        string? Cc,
        DateTimeOffset? SentOn,
        string? MessageId,
        string? BodyText,
        string? BodyHtml,
        IReadOnlyList<string> AttachmentNames);
}
