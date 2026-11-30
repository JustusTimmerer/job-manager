using JobManager.Application.Captures;

namespace JobManager.Application.Commands;

public sealed class DiscardMailHandler(CaptureInbox inbox)
{
    public Task HandleAsync(Guid pendingId, CancellationToken cancellationToken)
    {
        if (!inbox.RemoveMail(pendingId))
        {
            throw PendingMailFailures.NotAvailable(inbox, pendingId);
        }

        return Task.CompletedTask;
    }
}
