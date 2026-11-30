using JobManager.Application.SideWork;
using JobManager.Domain.Settings;

namespace JobManager.Application.Commands;

public sealed class SaveSettingHandler(
    ISettingRepository settings,
    WindowNotifications window,
    TimeProvider timeProvider)
{
    public async Task HandleAsync(string key, string value, CancellationToken cancellationToken)
    {
        DateTimeOffset localNow = timeProvider.GetLocalNow();
        if (await settings.FindAsync(key, cancellationToken) is { } setting)
        {
            setting.Change(value, localNow);
        }
        else
        {
            settings.Add(new Setting(key, value, localNow));
        }

        await settings.SaveChangesAsync(cancellationToken);
        window.SettingChanged(key);
    }
}
