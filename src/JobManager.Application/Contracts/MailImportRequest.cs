using Microsoft.AspNetCore.Mvc;

namespace JobManager.Application.Contracts;

// The Outlook add-in and the UI send the mail file as the body and describe it
// in headers. Without an application id, the mail waits until the user picks an
// application.
public sealed record MailImportRequest
{
    [FromQuery]
    public long? ApplicationId { get; init; }

    [FromHeader(Name = "X-File-Name")]
    public string? EscapedFileName { get; init; }

    [FromHeader(Name = "X-Mail-Direction")]
    public string? Direction { get; init => field = RequestText.Clean(value); }

    [FromHeader(Name = "X-Own-Addresses")]
    public string? OwnAddresses { get; init; }

    public required MailFile File { get; init; }

    public string FileName => string.IsNullOrWhiteSpace(EscapedFileName)
        ? "mail"
        : Uri.UnescapeDataString(EscapedFileName);
}
