using JobManager.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Application.Queries;

// Only the keys, so a value that is not valid JSON does not matter.
public sealed class SettingKeysQuery(JobManagerDbContext context)
{
    public async Task<IReadOnlyList<string>> ExecuteAsync(
        CancellationToken cancellationToken) =>
        await context.Settings
            .AsNoTracking()
            .OrderBy(setting => setting.Key)
            .Select(setting => setting.Key)
            .ToListAsync(cancellationToken);
}
