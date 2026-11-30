using JobManager.Domain.Settings;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Infrastructure.Repositories;

internal sealed class SettingRepository(JobManagerDbContext context) : ISettingRepository
{
    public Task<Setting?> FindAsync(
        string key,
        CancellationToken cancellationToken) =>
        context.Settings.SingleOrDefaultAsync(
            setting => setting.Key == key,
            cancellationToken);

    public void Add(Setting setting) => context.Settings.Add(setting);

    public async Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        try
        {
            await context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception)
            when (ConstraintViolations.IsPrimaryKey(exception)
                && exception.Entries
                    .Select(entry => entry.Entity)
                    .OfType<Setting>()
                    .FirstOrDefault() is { } added)
        {
            // Another caller added the key after this one found none. The value
            // saved last stays, as the check would have found the key and
            // changed it.
            context.Entry(added).State = EntityState.Detached;
            Setting stored = await context.Settings.SingleAsync(setting => setting.Key == added.Key, cancellationToken);
            stored.Change(added.Value, added.UpdatedAt);
            await context.SaveChangesAsync(cancellationToken);
        }
    }
}
