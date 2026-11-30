using JobManager.Application.Captures;
using JobManager.Application.Contracts;
using JobManager.Application.Queries;

namespace JobManager.Application.Commands;

public sealed class TakeMailHandler(CaptureInbox inbox, PendingMailDetailsQuery detailsQuery)
{
    public async Task<PendingMailResponse?> HandleAsync(
        CancellationToken cancellationToken) =>
        inbox.TakeMail() is { } pending
            ? await detailsQuery.ExecuteAsync(pending, cancellationToken)
            : null;
}
