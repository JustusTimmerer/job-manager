using JobManager.Application.Captures;
using JobManager.Application.Contracts;

namespace JobManager.Application.Queries;

public sealed class PendingMailQuery(CaptureInbox inbox, PendingMailDetailsQuery detailsQuery)
{
    public Task<PendingMailResponse> ExecuteAsync(
        Guid id,
        CancellationToken cancellationToken) =>
        detailsQuery.ExecuteAsync(
            inbox.GetMail(id) ?? throw PendingMailFailures.NoLongerPending(),
            cancellationToken);
}
