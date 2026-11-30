using JobManager.Application.Captures;

namespace JobManager.Application.Contracts;

public sealed record PendingMailSummaryResponse
{
    public required Guid Id { get; init; }

    public required string Subject { get; init; }

    public required string? From { get; init; }

    public required string? FromName { get; init; }

    public required DateTimeOffset Date { get; init; }

    public static PendingMailSummaryResponse FromPending(PendingMail pending) => new()
    {
        Id = pending.Id,
        Subject = pending.Mail.Subject,
        From = pending.Mail.From,
        FromName = pending.Mail.FromName,
        Date = pending.Mail.Date,
    };
}
