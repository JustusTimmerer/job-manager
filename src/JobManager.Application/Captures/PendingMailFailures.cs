using JobManager.Domain.SeedWork;

namespace JobManager.Application.Captures;

public static class PendingMailFailures
{
    public static NotFoundException NoLongerPending() =>
        new("This mail is no longer waiting. Send it again from Outlook.");

    public static ConflictException BeingAttached() => new("This mail is being attached right now.");

    public static DomainException NotAvailable(CaptureInbox inbox, Guid id) =>
        inbox.IsClaimed(id) ? BeingAttached() : NoLongerPending();
}
