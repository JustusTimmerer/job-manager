using JobManager.Domain.Applications;
using JobManager.Tests.Integration.Support.Races;

namespace JobManager.Tests.Integration.Support.Doubles;

// The real repository, with the first save held at the gate.
public sealed class GatedJobApplicationRepository(
    IJobApplicationRepository inner,
    FirstCallerGate gate)
    : IJobApplicationRepository
{
    public Task<JobApplication?> FindAsync(
        long id,
        CancellationToken cancellationToken) =>
        inner.FindAsync(id, cancellationToken);

    public Task<bool> ExistsAsync(
        long id,
        CancellationToken cancellationToken) =>
        inner.ExistsAsync(id, cancellationToken);

    public void Add(JobApplication application) => inner.Add(application);

    public void Remove(JobApplication application) => inner.Remove(application);

    public async Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        await gate.PassAsync().WaitAsync(cancellationToken);
        await inner.SaveChangesAsync(cancellationToken);
    }
}
