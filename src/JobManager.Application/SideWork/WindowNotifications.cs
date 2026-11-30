using JobManager.Application.Desktop;
using Microsoft.Extensions.Logging;

namespace JobManager.Application.SideWork;

// Tells the window about something that the caller did not ask the window for.
// A failing window must not decide the answer to the caller, so this is a
// containment boundary.
public sealed partial class WindowNotifications(IDesktopWindow window, ILogger<WindowNotifications> logger)
{
    public void BringToFront()
    {
        try
        {
            window.BringToFront();
        }
        catch (Exception exception)
        {
            LogSwallowed(exception, "bringing the window to the front");
        }
    }

    public void SettingChanged(string key)
    {
        try
        {
            window.SettingChanged(key);
        }
        catch (Exception exception)
        {
            LogSwallowed(exception, $"telling the window that the setting {key} changed");
        }
    }

    // The keys before an import, for SettingsReplacedAsync. Without them, the
    // window misses only the settings that the import removed.
    public async Task<IReadOnlyList<string>> ReadSettingKeysAsync(
        Func<Task<IReadOnlyList<string>>> readKeys)
    {
        try
        {
            return await readKeys();
        }
        catch (Exception exception)
        {
            LogSwallowed(exception, "reading the settings before an import");
            return [];
        }
    }

    // The window reads each setting that the import changed or removed.
    public async Task SettingsReplacedAsync(
        IEnumerable<string> earlierKeys,
        Func<Task<IReadOnlyList<string>>> readKeys)
    {
        try
        {
            foreach (string key in earlierKeys.Union(await readKeys()))
            {
                window.SettingChanged(key);
            }
        }
        catch (Exception exception)
        {
            LogSwallowed(
                exception,
                "telling the window about the imported settings");
        }
    }

    [LoggerMessage(LogLevel.Error, "Side work failed while {Work}. The answer to the caller stays unchanged.")]
    private partial void LogSwallowed(Exception exception, string work);
}
