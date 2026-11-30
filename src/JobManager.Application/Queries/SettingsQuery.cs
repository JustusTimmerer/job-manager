using System.Text.Json;
using JobManager.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Application.Queries;

public sealed class SettingsQuery(JobManagerDbContext context)
{
    public async Task<IReadOnlyDictionary<string, JsonElement>> ExecuteAsync(CancellationToken cancellationToken)
    {
        var settings = await context.Settings
            .AsNoTracking()
            .OrderBy(setting => setting.Key)
            .Select(setting => new { setting.Key, setting.Value })
            .ToListAsync(cancellationToken);
        return settings.ToDictionary(setting => setting.Key, setting => Parse(setting.Value), StringComparer.Ordinal);
    }

    private static JsonElement Parse(string value)
    {
        using var document = JsonDocument.Parse(value);
        return document.RootElement.Clone();
    }
}
