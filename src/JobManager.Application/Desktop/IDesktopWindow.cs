namespace JobManager.Application.Desktop;

public interface IDesktopWindow
{
    // Whether the system theme is dark, where the window hides it from the
    // page. Null where the page sees the system theme itself.
    bool? SystemDark { get; }

    void BringToFront();

    void SettingChanged(string key);
}
