namespace JobManager.Tests.Integration.Support;

public static class MailFiles
{
    public static string Eml(
        string messageId,
        string from = "Anna Schmidt <anna.schmidt@contoso-gmbh.example>",
        string to = "Alex <alex@example.com>",
        string subject = "Termin bestätigt",
        string date = "Wed, 07 Oct 2026 10:15:00 +0200",
        string text = "Wir freuen uns auf das Gespräch am Montag.",
        string? cc = null)
    {
        string[] lines =
        [
            $"From: {from}",
            .. to.Length == 0 ? Array.Empty<string>() : [$"To: {to}"],
            .. cc is null ? Array.Empty<string>() : [$"Cc: {cc}"],
            $"Subject: {subject}",
            $"Date: {date}",
            $"Message-ID: <{messageId}>",
            "MIME-Version: 1.0",
            "Content-Type: text/plain; charset=utf-8",
            string.Empty,
            text,
            string.Empty,
        ];
        return string.Join("\r\n", lines);
    }

    public static string HtmlEmlWithAttachment(string messageId, string html)
    {
        string[] lines =
        [
            "From: Anna Schmidt <anna.schmidt@contoso-gmbh.example>",
            "To: Alex <alex@example.com>",
            "Subject: Einladung zum Gespräch",
            "Date: Wed, 07 Oct 2026 10:15:00 +0200",
            $"Message-ID: <{messageId}>",
            "MIME-Version: 1.0",
            "Content-Type: multipart/mixed; boundary=\"b1\"",
            string.Empty,
            "--b1",
            "Content-Type: text/html; charset=utf-8",
            string.Empty,
            html,
            "--b1",
            "Content-Type: application/pdf; name=\"Agenda.pdf\"",
            "Content-Disposition: attachment; filename=\"Agenda.pdf\"",
            "Content-Transfer-Encoding: base64",
            string.Empty,
            "JVBERi0xLjQK",
            "--b1--",
            string.Empty,
        ];
        return string.Join("\r\n", lines);
    }
}
