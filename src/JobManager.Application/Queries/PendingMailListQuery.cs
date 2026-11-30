using JobManager.Application.Captures;
using JobManager.Application.Contracts;

namespace JobManager.Application.Queries;

public sealed class PendingMailListQuery(CaptureInbox inbox)
{
    public IReadOnlyList<PendingMailSummaryResponse> Execute() =>
        [
            .. inbox.PendingMails()
                .Select(PendingMailSummaryResponse.FromPending),
        ];
}
