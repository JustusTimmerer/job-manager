using JobManager.Domain.Applications;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Infrastructure.Repositories;

internal sealed class JobApplicationRepository(JobManagerDbContext context) : IJobApplicationRepository
{
    public Task<JobApplication?> FindAsync(
        long id,
        CancellationToken cancellationToken) =>
        context.Applications.SingleOrDefaultAsync(
            application => application.Id == id,
            cancellationToken);

    public Task<bool> ExistsAsync(
        long id,
        CancellationToken cancellationToken) =>
        context.Applications.AnyAsync(
            application => application.Id == id,
            cancellationToken);

    public void Add(JobApplication application) => context.Applications.Add(application);

    public void Remove(JobApplication application) => context.Applications.Remove(application);

    public async Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        try
        {
            await context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
            when (ChangedApplication() is { } changed)
        {
            // Another caller deleted the application after this one loaded it,
            // so the update finds no row.
            throw JobApplicationFailures.NotFound(changed.Id);
        }
    }

    private JobApplication? ChangedApplication() =>
        context.ChangeTracker.Entries<JobApplication>()
            .Where(entry =>
                entry.State is EntityState.Modified or EntityState.Deleted)
            .Select(entry => entry.Entity)
            .FirstOrDefault();
}
