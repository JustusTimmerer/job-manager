namespace JobManager.Domain.Applications;

public interface IJobApplicationRepository
{
    Task<JobApplication?> FindAsync(long id, CancellationToken cancellationToken);

    Task<bool> ExistsAsync(long id, CancellationToken cancellationToken);

    void Add(JobApplication application);

    void Remove(JobApplication application);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
