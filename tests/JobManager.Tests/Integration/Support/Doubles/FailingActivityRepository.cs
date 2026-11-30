using JobManager.Domain.Activities;

namespace JobManager.Tests.Integration.Support.Doubles;

public sealed class FailingActivityRepository(Exception failure) : IActivityRepository
{
    public Task<Activity?> FindAsync(
        long id,
        CancellationToken cancellationToken) =>
        Task.FromResult<Activity?>(null);

    public Task<Activity?> FindByFileAsync(
        long fileId,
        CancellationToken cancellationToken) =>
        Task.FromResult<Activity?>(null);

    public Task<bool> IsMailAttachedAsync(
        long applicationId,
        string messageId,
        CancellationToken cancellationToken) =>
        Task.FromResult(false);

    public void Add(Activity activity)
    {
        // Nothing is stored, because the save fails.
    }

    public void Remove(Activity activity)
    {
        // Nothing is removed, because the save fails.
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken) => throw failure;
}
