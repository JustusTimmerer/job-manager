using JobManager.Domain.Settings;

namespace JobManager.Tests.Integration.Support.Doubles;

public sealed class FailingSettingRepository(Exception failure) : ISettingRepository
{
    public Task<Setting?> FindAsync(
        string key,
        CancellationToken cancellationToken) =>
        Task.FromResult<Setting?>(null);

    public void Add(Setting setting)
    {
        // Nothing is stored, because the save fails.
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken) => throw failure;
}
