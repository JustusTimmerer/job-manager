namespace JobManager.Application.Contracts;

public sealed record PendingMailResponse
{
    public required Guid Id { get; init; }

    public required string Subject { get; init; }

    public required string? From { get; init; }

    public required string? FromName { get; init; }

    public required string? To { get; init; }

    public required string? Cc { get; init; }

    public required DateTimeOffset Date { get; init; }

    public required string Direction { get; init; }

    public required string? BodyText { get; init; }

    public required IReadOnlyList<string> AttachmentNames { get; init; }

    public required string FileName { get; init; }

    public required long Size { get; init; }

    public required IReadOnlyList<MailSuggestionResponse> Suggestions { get; init; }

    public required IReadOnlyList<long> AttachedTo { get; init; }
}
