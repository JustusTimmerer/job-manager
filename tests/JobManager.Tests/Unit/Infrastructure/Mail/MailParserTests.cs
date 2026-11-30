using System.Security.Cryptography;
using System.Security.Cryptography.Pkcs;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using JobManager.Domain.Mail;
using JobManager.Domain.SeedWork;
using JobManager.Infrastructure.Mail;
using OpenMcdf;

namespace JobManager.Tests.Unit.Infrastructure.Mail;

public sealed class MailParserTests
{
    private const string MessageClassStream = "__substg1.0_001A001F";

    private const string BodyStream = "__substg1.0_1000001F";

    private const string HtmlBodyStream = "__substg1.0_10130102";

    private const string AttachmentStorage = "__attach_version1.0_#00000000";

    private const string SignedText = "Bitte kommen Sie am Freitag.\r\nContoso HR";

    private const string SignedEntity =
        "Content-Type: text/plain; charset=us-ascii\r\n\r\n" + SignedText + "\r\n";

    private static readonly string[] _attachmentNameStreams =
    [
        "__substg1.0_3001001F",
        "__substg1.0_3704001F",
        "__substg1.0_3707001F",
    ];

    private static readonly DateTimeOffset _importedAt = new(2026, 10, 8, 9, 30, 0, TimeSpan.FromHours(2));

    private readonly MailParser _reader = new();

    [Fact]
    public void Read_OutlookMsgFile_ReadsHeadersBodyAndAttachmentAndKeepsTheOriginal()
    {
        byte[] data = OutlookInvitation();

        ParsedMail mail = _reader.Read(data, "Einladung.msg", _importedAt);

        Assert.Equal("Einladung zum Gespräch", mail.Subject);
        Assert.Equal(
            ("anna.schmidt@contoso.example", "Anna Schmidt"),
            (mail.From, mail.FromName));
        Assert.Equal("Alex <alex@example.com>", mail.To);
        Assert.Equal("Contoso HR <hr@contoso.example>", mail.Cc);
        Assert.Equal(new DateTimeOffset(2026, 10, 7, 8, 15, 0, TimeSpan.Zero), mail.Date);
        Assert.Equal(TimeSpan.Zero, mail.Date.Offset);
        Assert.Equal("<einladung@contoso.example>", mail.MessageId);
        Assert.Equal("Hallo Alex,\r\nwir laden Sie zum Gespräch ein.", mail.BodyText);
        Assert.Equal(
            "<html><body><p>Hallo Alex,</p>"
                + "<p>wir laden Sie zum Gespräch ein.</p></body></html>",
            mail.BodyHtml);
        Assert.Equal(["Agenda.txt"], mail.AttachmentNames);
        Assert.Equal(("Einladung.msg", MailContentTypes.Msg), (mail.FileName, mail.ContentType));
        Assert.Same(data, mail.Original);
    }

    [Fact]
    public void Read_OutlookMsgFileWithLineFeedsOnly_KeepsTheLineEndingsOfTheMail()
    {
        byte[] data = WithStream(
            OutlookInvitation(),
            BodyStream,
            "Hallo Alex,\nwir laden Sie ein.");

        ParsedMail mail = _reader.Read(data, "Einladung.msg", _importedAt);

        Assert.Equal("Hallo Alex,\nwir laden Sie ein.", mail.BodyText);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("Diese Nachricht ist signiert.")]
    public void Read_SignedOutlookMsgFile_ReadsTheSignedBody(string? outerBody)
    {
        byte[] data = Signed(OutlookInvitation(), outerBody);

        ParsedMail mail = _reader.Read(data, "Signiert.msg", _importedAt);

        Assert.Equal(SignedText, mail.BodyText);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("Diese Nachricht ist signiert.")]
    public void Read_ClearSignedOutlookMsgFile_ReadsTheSignedBody(string? outerBody)
    {
        byte[] data = ClearSigned(OutlookInvitation(), outerBody);

        ParsedMail mail = _reader.Read(data, "Signiert.msg", _importedAt);

        Assert.Equal(SignedText, mail.BodyText);
    }

    [Theory]
    [InlineData("IPM.Note")]
    [InlineData("ipm.note")]
    [InlineData("IPM.Schedule.Meeting.Request")]
    [InlineData("REPORT.IPM.Note.NDR")]
    public void Read_OutlookFileWithAMessageClass_ReadsTheMail(string messageClass)
    {
        byte[] data = WithMessageClass(OutlookInvitation(), messageClass);

        Assert.Equal(
            "Einladung zum Gespräch",
            _reader.Read(data, "Einladung.msg", _importedAt).Subject);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("IPF.Note")]
    public void Read_OutlookFileWithoutAMailMessageClass_ThrowsMailFormatException(
        string? messageClass)
    {
        byte[] data = WithMessageClass(OutlookInvitation(), messageClass);

        MailFormatException error = Assert.Throws<MailFormatException>(
            () => _reader.Read(data, "Einladung.msg", _importedAt));

        Assert.Equal("The file is not a mail in .msg or .eml format.", error.Message);
    }

    [Fact]
    public void Read_CompoundFileThatIsNoMail_ThrowsMailFormatException()
    {
        byte[] data = CompoundFile(
            "WordDocument",
            Encoding.ASCII.GetBytes("Lebenslauf"));

        MailFormatException error = Assert.Throws<MailFormatException>(
            () => _reader.Read(data, "Lebenslauf.doc", _importedAt));

        Assert.Equal("The file is not a mail in .msg or .eml format.", error.Message);
    }

    [Fact]
    public void Read_PlainTextMail_ReadsHeadersAndBodyAndKeepsTheOriginal()
    {
        byte[] data = Encoding.UTF8.GetBytes(Eml(
            "From: Anna Schmidt <anna.schmidt@contoso-gmbh.example>",
            "To: Alex <alex@example.com>, hr@contoso-gmbh.example",
            "Cc: Bob <bob@contoso-gmbh.example>",
            "Subject: Termin bestätigt",
            "Date: Wed, 07 Oct 2026 10:15:00 +0200",
            "Message-ID: <termin@contoso-gmbh.example>",
            "Content-Type: text/plain; charset=utf-8",
            "",
            "Wir freuen uns auf das Gespräch."));

        ParsedMail mail = _reader.Read(data, "Termin.eml", _importedAt);

        Assert.Equal("Termin bestätigt", mail.Subject);
        Assert.Equal(("anna.schmidt@contoso-gmbh.example", "Anna Schmidt"), (mail.From, mail.FromName));
        Assert.Equal("Alex <alex@example.com>; hr@contoso-gmbh.example", mail.To);
        Assert.Equal("Bob <bob@contoso-gmbh.example>", mail.Cc);
        Assert.Equal(new DateTimeOffset(2026, 10, 7, 8, 15, 0, TimeSpan.Zero), mail.Date);
        Assert.Equal(TimeSpan.Zero, mail.Date.Offset);
        Assert.Equal("termin@contoso-gmbh.example", mail.MessageId);
        Assert.Equal("Wir freuen uns auf das Gespräch.", mail.BodyText);
        Assert.Null(mail.BodyHtml);
        Assert.Empty(mail.AttachmentNames);
        Assert.Equal(("Termin.eml", MailContentTypes.Eml), (mail.FileName, mail.ContentType));
        Assert.Same(data, mail.Original);
    }

    [Fact]
    public void Read_HtmlOnlyMailWithAttachment_DerivesTextAndListsTheAttachment()
    {
        byte[] data = Encoding.UTF8.GetBytes(Eml(
            "From: anna.schmidt@contoso-gmbh.example",
            "Subject: Einladung",
            "Content-Type: multipart/mixed; boundary=\"b1\"",
            "",
            "--b1",
            "Content-Type: text/html; charset=utf-8",
            "",
            "<html><head><style>p { color: red; }</style></head>"
                + "<body><p>Hallo&nbsp;Alex</p>"
                + "<script>track()</script>"
                + "<p>Termin &amp; Ort</p></body></html>",
            "--b1",
            "Content-Type: application/pdf; name=\"Agenda.pdf\"",
            "Content-Disposition: attachment; filename=\"Agenda.pdf\"",
            "Content-Transfer-Encoding: base64",
            "",
            "JVBERi0xLjQK",
            "--b1--"));

        ParsedMail mail = _reader.Read(data, "Einladung.eml", _importedAt);

        Assert.Equal("Hallo Alex\nTermin & Ort", mail.BodyText);
        Assert.StartsWith("<html>", mail.BodyHtml, StringComparison.Ordinal);
        Assert.Equal(["Agenda.pdf"], mail.AttachmentNames);
        Assert.Null(mail.FromName);
    }

    [Fact]
    public void Read_MailWithoutSubject_UsesThePlaceholder()
    {
        byte[] data = Encoding.UTF8.GetBytes(Eml("From: anna@contoso.example", "", "Hallo"));

        Assert.Equal("(no subject)", _reader.Read(data, "mail.eml", _importedAt).Subject);
    }

    [Fact]
    public void Read_MailWithoutDate_UsesTheImportTimeInUtc()
    {
        byte[] data = Encoding.UTF8.GetBytes(Eml("From: anna@contoso.example", "Subject: Hallo", "", "Hallo"));

        ParsedMail mail = _reader.Read(data, "mail.eml", _importedAt);

        Assert.Equal(_importedAt, mail.Date);
        Assert.Equal(TimeSpan.Zero, mail.Date.Offset);
    }

    [Theory]
    [InlineData(new byte[0])]
    [InlineData(new byte[] { 0x48, 0x61, 0x6C, 0x6C, 0x6F })]
    [InlineData(new byte[] { 0xD0, 0xCF, 0x11, 0xE0, 0x00, 0x01, 0x02, 0x03, 0x04 })]
    public void Read_DataThatIsNoMail_ThrowsMailFormatException(byte[] data)
    {
        MailFormatException error = Assert.Throws<MailFormatException>(
            () => _reader.Read(data, "mail.eml", _importedAt));

        Assert.Equal("The file is not a mail in .msg or .eml format.", error.Message);
    }

    [Theory]
    [InlineData("Termin.eml", "Termin.eml")]
    [InlineData("Termin.EML", "Termin.EML")]
    [InlineData("Termin", "Termin.eml")]
    [InlineData("Termin.msg", "Termin.eml")]
    [InlineData("   ", "mail.eml")]
    [InlineData("folder/Termin.eml", "Termin.eml")]
    [InlineData("folder\\Termin.eml", "Termin.eml")]
    [InlineData("Re: Angebot?.eml", "Re Angebot.eml")]
    [InlineData("a<b>c|d*e\"f.eml", "abcdef.eml")]
    [InlineData("Tab\tName.eml", "TabName.eml")]
    public void Read_FileName_KeepsTheNameWithoutForbiddenCharactersAndWithTheMailExtension(
        string fileName,
        string storedName)
    {
        byte[] data = Encoding.UTF8.GetBytes(Eml("From: anna@contoso.example", "Subject: Hallo", "", "Hallo"));

        Assert.Equal(storedName, _reader.Read(data, fileName, _importedAt).FileName);
    }

    [Theory]
    [InlineData("CON", "_CON.eml")]
    [InlineData("nul.eml", "_nul.eml")]
    [InlineData("COM1.report.eml", "_COM1.report.eml")]
    [InlineData("LPT9 .eml", "_LPT9 .eml")]
    [InlineData("CONTOSO.eml", "CONTOSO.eml")]
    [InlineData("CONIN$.eml", "_CONIN$.eml")]
    [InlineData("conout$.eml", "_conout$.eml")]
    [InlineData("CONIN.eml", "CONIN.eml")]
    public void Read_FileNameThatIsAReservedDeviceName_StoresTheNameWithAPrefix(string fileName, string storedName)
    {
        byte[] data = Encoding.UTF8.GetBytes(Eml("From: anna@contoso.example", "Subject: Hallo", "", "Hallo"));

        Assert.Equal(storedName, _reader.Read(data, fileName, _importedAt).FileName);
    }

    [Fact]
    public void Read_LongFileNameWithACharacterOfTwoUnitsAtTheLimit_CutsBeforeTheCharacter()
    {
        byte[] data = Encoding.UTF8.GetBytes(Eml("From: anna@contoso.example", "Subject: Hallo", "", "Hallo"));
        string fileName = new string('a', 119) + "\U0001F600" + "bcd.eml";

        string stored = _reader.Read(data, fileName, _importedAt).FileName;

        Assert.Equal(new string('a', 119) + ".eml", stored);
    }

    [Theory]
    [InlineData(116, 120)]
    [InlineData(130, 124)]
    public void Read_LongFileName_CutsTheNameToItsLimit(int nameLength, int storedLength)
    {
        byte[] data = Encoding.UTF8.GetBytes(Eml("From: anna@contoso.example", "Subject: Hallo", "", "Hallo"));

        string stored = _reader.Read(data, new string('a', nameLength) + ".eml", _importedAt).FileName;

        Assert.Equal(storedLength, stored.Length);
        Assert.EndsWith(".eml", stored, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("<p> </p><br/>")]
    public void HtmlToText_NoText_ReturnsNull(string? html)
    {
        Assert.Null(MailParser.HtmlToText(html));
    }

    [Fact]
    public void HtmlToText_ManyLineBreaks_KeepsAtMostOneEmptyLine()
    {
        Assert.Equal("Eins\n\nZwei", MailParser.HtmlToText("Eins<br><br><br><br>Zwei"));
    }

    [Fact]
    public async Task HtmlToText_ManyStyleTagsWithoutEnd_FinishesWithinTheBudget()
    {
        string html = string.Concat(Enumerable.Repeat("<style>" + new string('x', 200), 4_000));

        string? text = await Task.Run(
            () => MailParser.HtmlToText(html),
            TestContext.Current.CancellationToken)
            .WaitAsync(
                TimeSpan.FromSeconds(5),
                TestContext.Current.CancellationToken);

        Assert.StartsWith("xxx", text, StringComparison.Ordinal);
    }

    private static string Eml(params string[] lines) => string.Join("\r\n", lines) + "\r\n";

    // MsgKit 3.0.6 made this file from made-up data, not Outlook.
    private static byte[] OutlookInvitation() =>
        File.ReadAllBytes(Path.Combine(
            AppContext.BaseDirectory,
            "Unit",
            "Infrastructure",
            "Mail",
            "Fixtures",
            "invitation.msg"));

    private static byte[] CompoundFile(string streamName, byte[] content)
    {
        using var data = new MemoryStream();
        using (var root = RootStorage.Create(
            data,
            OpenMcdf.Version.V3,
            StorageModeFlags.LeaveOpen))
        {
            using CfbStream stream = root.CreateStream(streamName);
            stream.Write(content);
        }

        return data.ToArray();
    }

    private static byte[] Signed(byte[] msg, string? outerBody)
    {
        var signed = new SignedCms(
            new ContentInfo(Encoding.ASCII.GetBytes(SignedEntity)),
            detached: false);
        Sign(signed);
        return WithSignedAttachment(
            msg,
            "IPM.Note.SMIME",
            outerBody,
            signed.Encode(),
            "application/pkcs7-mime");
    }

    private static byte[] ClearSigned(byte[] msg, string? outerBody)
    {
        var signature = new SignedCms(
            new ContentInfo(Encoding.ASCII.GetBytes(SignedEntity)),
            detached: true);
        Sign(signature);
        string mime = string.Join(
            "\r\n",
            "Content-Type: multipart/signed; "
                + "protocol=\"application/pkcs7-signature\"; "
                + "micalg=sha-256; boundary=\"b1\"",
            "",
            "--b1",
            SignedEntity,
            "--b1",
            "Content-Type: application/pkcs7-signature; name=\"smime.p7s\"",
            "Content-Transfer-Encoding: base64",
            "Content-Disposition: attachment; filename=\"smime.p7s\"",
            "",
            Convert.ToBase64String(signature.Encode()),
            "--b1--",
            "");
        return WithSignedAttachment(
            msg,
            "IPM.Note.SMIME.MultipartSigned",
            outerBody,
            Encoding.ASCII.GetBytes(mime),
            "multipart/signed");
    }

    private static void Sign(SignedCms content)
    {
        using var key = RSA.Create(2048);
        var request = new CertificateRequest(
            "CN=Contoso HR, E=hr@contoso.example",
            key,
            HashAlgorithmName.SHA256,
            RSASignaturePadding.Pkcs1);
        using X509Certificate2 certificate = request.CreateSelfSigned(
            DateTimeOffset.UtcNow.AddDays(-1),
            DateTimeOffset.UtcNow.AddDays(1));
        content.ComputeSignature(new CmsSigner(certificate));
    }

    private static byte[] WithSignedAttachment(
        byte[] msg,
        string messageClass,
        string? outerBody,
        byte[] attachmentData,
        string mimeTag)
    {
        using var data = new MemoryStream();
        data.Write(msg);
        using (var root = RootStorage.Open(data, StorageModeFlags.LeaveOpen))
        {
            Replace(root, MessageClassStream, messageClass);
            root.Delete(BodyStream);
            if (outerBody is not null)
            {
                Replace(root, BodyStream, outerBody);
            }

            root.Delete(HtmlBodyStream);
            Storage attachment = root.OpenStorage(AttachmentStorage);
            Replace(attachment, "__substg1.0_37010102", attachmentData);
            foreach (string name in _attachmentNameStreams)
            {
                Replace(attachment, name, "smime.p7m");
            }

            Replace(attachment, "__substg1.0_370E001F", mimeTag);
        }

        return data.ToArray();
    }

    private static void Replace(Storage storage, string streamName, string value) =>
        Replace(storage, streamName, Encoding.Unicode.GetBytes(value));

    private static void Replace(Storage storage, string streamName, byte[] value)
    {
        storage.Delete(streamName);
        using CfbStream stream = storage.CreateStream(streamName);
        stream.Write(value);
    }

    private static byte[] WithMessageClass(byte[] msg, string? messageClass) =>
        WithStream(msg, MessageClassStream, messageClass);

    private static byte[] WithStream(byte[] msg, string streamName, string? value)
    {
        using var data = new MemoryStream();
        data.Write(msg);
        using (var root = RootStorage.Open(data, StorageModeFlags.LeaveOpen))
        {
            root.Delete(streamName);
            if (value is not null)
            {
                using CfbStream stream = root.CreateStream(streamName);
                stream.Write(Encoding.Unicode.GetBytes(value));
            }
        }

        return data.ToArray();
    }
}
