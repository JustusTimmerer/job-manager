namespace JobManager.Domain.Activities;

public interface IActivityRepository
{
    Task<Activity?> FindAsync(long id, CancellationToken cancellationToken);

    Task<Activity?> FindByFileAsync(long fileId, CancellationToken cancellationToken);

    Task<bool> IsMailAttachedAsync(long applicationId, string messageId, CancellationToken cancellationToken);

    void Add(Activity activity);

    void Remove(Activity activity);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
