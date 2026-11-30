using JobManager.Domain.Settings;
using JobManager.Tests.Integration.Support.Races;

namespace JobManager.Tests.Integration.Support.Doubles;

// The real repository, with the first caller held at the gate after its load.
public sealed class HeldSettingRepository(ISettingRepository inner, FirstCallerGate gate) : ISettingRepository
{
    public async Task<Setting?> FindAsync(string key, CancellationToken cancellationToken)
    {
        Setting? setting = await inner.FindAsync(key, cancellationToken);
        await gate.PassAsync().WaitAsync(cancellationToken);
        return setting;
    }

    public void Add(Setting setting) => inner.Add(setting);

    public Task SaveChangesAsync(CancellationToken cancellationToken) => inner.SaveChangesAsync(cancellationToken);
}
