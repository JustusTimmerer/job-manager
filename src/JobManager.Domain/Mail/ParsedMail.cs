using JobManager.Domain.Activities;

namespace JobManager.Domain.Mail;

public sealed class ParsedMail
{
    public required string Subject { get; init; }
    public string? From { get; init; }
    public string? FromName { get; init; }
    public string? To { get; init; }
    public string? Cc { get; init; }
    public DateTimeOffset Date { get; init; }
    public string? MessageId { get; init; }
    public string? BodyText { get; init; }
    public string? BodyHtml { get; init; }
    public required string[] AttachmentNames { get; init; }
    public required string FileName { get; init; }
    public required string ContentType { get; init; }
    public required byte[] Original { get; init; }

    public string DirectionFor(IReadOnlySet<string> ownAddresses) =>
        MailMatcher.ExtractAddresses(From).Any(ownAddresses.Contains)
            ? Directions.Outgoing
            : Directions.Incoming;
}
