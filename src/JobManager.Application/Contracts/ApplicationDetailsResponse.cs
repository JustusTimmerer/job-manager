using JobManager.Domain.Applications;

namespace JobManager.Application.Contracts;

public sealed record ApplicationDetailsResponse
{
    public required ApplicationResponse Application { get; init; }

    public required IReadOnlyList<HistoryEntryResponse> History { get; init; }

    public static ApplicationDetailsResponse From(JobApplication application) => new()
    {
        Application = ApplicationResponse.From(application),
        History =
        [
            .. application.History
                .OrderBy(entry => entry.ChangedAt)
                .ThenBy(entry => entry.Id)
                .Select(HistoryEntryResponse.From),
        ],
    };
}
