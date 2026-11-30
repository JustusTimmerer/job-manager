using JobManager.Domain.Activities;
using JobManager.Tests.Integration.Support.Races;

namespace JobManager.Tests.Integration.Support.Doubles;

// The real repository, with the first save held at the gate.
public sealed class GatedActivityRepository(IActivityRepository inner, FirstCallerGate gate) : IActivityRepository
{
    public Task<Activity?> FindAsync(
        long id,
        CancellationToken cancellationToken) =>
        inner.FindAsync(id, cancellationToken);

    public Task<Activity?> FindByFileAsync(
        long fileId,
        CancellationToken cancellationToken) =>
        inner.FindByFileAsync(fileId, cancellationToken);

    public Task<bool> IsMailAttachedAsync(
        long applicationId,
        string messageId,
        CancellationToken cancellationToken) =>
        inner.IsMailAttachedAsync(applicationId, messageId, cancellationToken);

    public void Add(Activity activity) => inner.Add(activity);

    public void Remove(Activity activity) => inner.Remove(activity);

    public async Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        await gate.PassAsync().WaitAsync(cancellationToken);
        await inner.SaveChangesAsync(cancellationToken);
    }
}
