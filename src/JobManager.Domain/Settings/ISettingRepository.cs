namespace JobManager.Domain.Settings;

public interface ISettingRepository
{
    Task<Setting?> FindAsync(string key, CancellationToken cancellationToken);

    void Add(Setting setting);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
