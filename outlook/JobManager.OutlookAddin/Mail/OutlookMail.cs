using System.Globalization;
using System.Text;
using JobManager.OutlookAddin.Com;
using JobManager.OutlookAddin.Diagnostics;

namespace JobManager.OutlookAddin.Mail;

// Read-only: never sends, replies, forwards, moves or changes an item, and
// never answers a meeting request.
internal static class OutlookMail
{
    private const int ClassMail = 43;
    private const int ClassMeetingRequest = 53;
    private const int ClassMeetingCancellation = 54;
    private const int ClassMeetingResponseNegative = 55;
    private const int ClassMeetingResponsePositive = 56;
    private const int ClassMeetingResponseTentative = 57;
    private const int ClassExplorer = 34;
    private const int ClassInspector = 35;
    private const int ClassSelection = 74;
    private const int SaveAsMsgUnicode = 9;
    private const int FolderSentMail = 5;

    private static readonly int[] _exportableClasses =
    [
        ClassMail,
        ClassMeetingRequest,
        ClassMeetingCancellation,
        ClassMeetingResponseNegative,
        ClassMeetingResponsePositive,
        ClassMeetingResponseTentative,
    ];

    public static List<object> SelectedMails(object? context)
    {
        var mails = new List<object>();
        if (context is null)
        {
            return mails;
        }
        dynamic target = context;
        int kind = target.Class;
        switch (kind)
        {
            case ClassSelection:
                AddFromSelection(context, mails);
                break;
            case ClassExplorer:
                object? selection = null;
                try
                {
                    selection = target.Selection;
                    AddFromSelection(selection, mails);
                }
                finally
                {
                    ComObjects.Release(selection);
                }
                break;
            case ClassInspector:
                AddIfMail(target.CurrentItem, mails);
                break;
        }
        return mails;
    }

    public static string[] OwnAddresses(object session)
    {
        var addresses = new List<string>();
        object? accounts = null;
        try
        {
            accounts = ((dynamic)session).Accounts;
            int count = ((dynamic)accounts).Count;
            for (int i = 1; i <= count; i++)
            {
                object? account = null;
                try
                {
                    account = ((dynamic)accounts).Item(i);
                    string? address = ((dynamic)account).SmtpAddress;
                    if (!string.IsNullOrWhiteSpace(address))
                    {
                        addresses.Add(address.Trim().ToLowerInvariant());
                    }
                }
                catch (Exception exception)
                {
                    SwallowedExceptions.Expected(
                        "reading the SMTP address of a mail account",
                        exception);
                }
                finally
                {
                    ComObjects.Release(account);
                }
            }
        }
        catch (Exception exception)
        {
            SwallowedExceptions.Expected("reading the mail accounts", exception);
        }
        finally
        {
            ComObjects.Release(accounts);
        }
        return [.. addresses.Distinct()];
    }

    public static ExportedMail Export(object item, string[] ownAddresses)
    {
        dynamic mail = item;
        string subject = mail.Subject ?? "";
        string directory = Path.Combine(Path.GetTempPath(), "JobManager", "outlook");
        Directory.CreateDirectory(directory);
        DeleteOldCopies(directory);
        string path = Path.Combine(directory, Guid.NewGuid().ToString("N") + ".msg");
        byte[] data;
        try
        {
            mail.SaveAs(path, SaveAsMsgUnicode);
            data = File.ReadAllBytes(path);
        }
        finally
        {
            try
            {
                File.Delete(path);
            }
            catch (Exception exception)
            {
                SwallowedExceptions.Unexpected(
                    "deleting the temporary copy of a mail",
                    exception);
            }
        }

        return new ExportedMail(
            subject.Length == 0 ? "(no subject)" : subject,
            FileNameFor(subject),
            data,
            DirectionOf(item, ownAddresses));
    }

    public static string SubjectOf(object item)
    {
        try
        {
            string? subject = ((dynamic)item).Subject;
            return subject is { Length: > 0 } ? subject : "(no subject)";
        }
        catch (Exception exception)
        {
            SwallowedExceptions.Expected("reading the subject of a mail", exception);
            return "(subject unreadable)";
        }
    }

    private static void DeleteOldCopies(string directory)
    {
        DateTime limit = DateTime.UtcNow.AddDays(-1);
        foreach (string copy in Directory.GetFiles(directory, "*.msg"))
        {
            try
            {
                if (File.GetLastWriteTimeUtc(copy) < limit)
                {
                    File.SetAttributes(copy, FileAttributes.Normal);
                    File.Delete(copy);
                }
            }
            catch (Exception exception)
            {
                SwallowedExceptions.Expected(
                    "deleting an old copy of a mail",
                    exception);
            }
        }
    }

    private static void AddFromSelection(object selection, List<object> mails)
    {
        dynamic items = selection;
        int count = items.Count;
        for (int i = 1; i <= count; i++)
        {
            AddIfMail(items.Item(i), mails);
        }
    }

    private static void AddIfMail(object? item, List<object> mails)
    {
        if (item is null)
        {
            return;
        }
        try
        {
            int kind = ((dynamic)item).Class;
            if (_exportableClasses.Contains(kind))
            {
                mails.Add(item);
                return;
            }
        }
        catch (Exception exception)
        {
            SwallowedExceptions.Expected(
                "reading the class of a selected item",
                exception);
        }
        ComObjects.Release(item);
    }

    private static string DirectionOf(object item, string[] ownAddresses)
    {
        try
        {
            if (IsInSentFolder(item))
            {
                return "outgoing";
            }
        }
        catch (Exception exception)
        {
            SwallowedExceptions.Expected("finding the Sent Items folder", exception);
        }
        try
        {
            string? sender = ((dynamic)item).SenderEmailAddress;
            if (!string.IsNullOrEmpty(sender)
                && ownAddresses.Contains(sender.Trim().ToLowerInvariant()))
            {
                return "outgoing";
            }
        }
        catch (Exception exception)
        {
            SwallowedExceptions.Expected("reading the sender address", exception);
        }
        return "incoming";
    }

    private static bool IsInSentFolder(object item)
    {
        object? parent = null;
        object? store = null;
        object? sent = null;
        try
        {
            parent = ((dynamic)item).Parent;
            store = ((dynamic)parent).Store;
            sent = ((dynamic)store).GetDefaultFolder(FolderSentMail);
            string? parentId = ((dynamic)parent).EntryID;
            string? sentId = ((dynamic)sent).EntryID;
            return !string.IsNullOrEmpty(parentId)
                && string.Equals(
                    parentId,
                    sentId,
                    StringComparison.OrdinalIgnoreCase);
        }
        finally
        {
            ComObjects.Release(sent);
            ComObjects.Release(store);
            ComObjects.Release(parent);
        }
    }

    internal static string FileNameFor(string subject)
    {
        char[] invalidCharacters = Path.GetInvalidFileNameChars();
        var name = new StringBuilder();
        foreach (char character in subject)
        {
            name.Append(invalidCharacters.Contains(character) ? '_' : character);
        }
        string clean = name.ToString().Trim().Trim('.');
        if (clean.Length == 0)
        {
            clean = "mail";
        }
        const int MaxLength = 100;
        if (clean.Length > MaxLength)
        {
            int end = StringInfo
                .ParseCombiningCharacters(clean)
                .Last(start => start <= MaxLength);
            clean = clean.Substring(0, end);
        }
        return clean + ".msg";
    }
}
