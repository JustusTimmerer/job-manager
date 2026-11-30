namespace JobManager.Domain.SeedWork;

// Commits every save inside the work together, or none of them.
public interface IUnitOfWork
{
    Task<TResult> ExecuteAsync<TResult>(Func<Task<TResult>> work, CancellationToken cancellationToken);
}
