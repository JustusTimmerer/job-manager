using JobManager.Domain.Mail;

namespace JobManager.Application.Contracts;

public sealed record MailSuggestionResponse
{
    public required long ApplicationId { get; init; }

    public required int Score { get; init; }

    public required string Reason { get; init; }

    public static MailSuggestionResponse From(MailSuggestion suggestion) => new()
    {
        ApplicationId = suggestion.ApplicationId,
        Score = suggestion.Score,
        Reason = suggestion.Reason,
    };
}
