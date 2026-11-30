using JobManager.Domain.Settings;
using JobManager.Tests.Integration.Support.Races;

namespace JobManager.Tests.Integration.Support.Doubles;

// The real repository, with each caller held after its load until all callers
// have loaded.
public sealed class GatedSettingRepository(ISettingRepository inner, MeetingPoint meetingPoint) : ISettingRepository
{
    public async Task<Setting?> FindAsync(string key, CancellationToken cancellationToken)
    {
        Setting? setting = await inner.FindAsync(key, cancellationToken);
        await meetingPoint.ArriveAsync().WaitAsync(cancellationToken);
        return setting;
    }

    public void Add(Setting setting) => inner.Add(setting);

    public Task SaveChangesAsync(CancellationToken cancellationToken) => inner.SaveChangesAsync(cancellationToken);
}
