using JobManager.Domain.Activities;
using JobManager.Domain.Applications;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Infrastructure.Repositories;

internal sealed class ActivityRepository(JobManagerDbContext context) : IActivityRepository
{
    public Task<Activity?> FindAsync(
        long id,
        CancellationToken cancellationToken) =>
        context.Activities
            .Include(activity => activity.Files)
            .SingleOrDefaultAsync(
                activity => activity.Id == id,
                cancellationToken);

    public Task<Activity?> FindByFileAsync(
        long fileId,
        CancellationToken cancellationToken) =>
        context.Activities
            .Include(activity => activity.Files)
            .SingleOrDefaultAsync(
                activity => activity.Files.Any(file => file.Id == fileId),
                cancellationToken);

    public Task<bool> IsMailAttachedAsync(
        long applicationId,
        string messageId,
        CancellationToken cancellationToken) =>
        context.Activities.AnyAsync(
            activity => activity.ApplicationId == applicationId
                && activity.EmailMessageId == messageId,
            cancellationToken);

    public void Add(Activity activity) => context.Activities.Add(activity);

    public void Remove(Activity activity) => context.Activities.Remove(activity);

    public async Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        try
        {
            await context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
            when (ChangedActivity() is { } changed)
        {
            // Another caller deleted the activity after this one loaded it.
            throw ActivityFailures.NotFound(changed.Id);
        }
        catch (DbUpdateException exception)
            when (ConstraintViolations.IsForeignKey(exception)
                && exception.Entries
                    .Select(entry => entry.Entity)
                    .OfType<Activity>()
                    .FirstOrDefault() is { } activity)
        {
            // The application was deleted after the check that it exists.
            throw JobApplicationFailures.NotFound(activity.ApplicationId);
        }
    }

    private Activity? ChangedActivity() =>
        context.ChangeTracker.Entries<Activity>()
            .Where(entry =>
                entry.State is EntityState.Modified or EntityState.Deleted)
            .Select(entry => entry.Entity)
            .FirstOrDefault();
}
