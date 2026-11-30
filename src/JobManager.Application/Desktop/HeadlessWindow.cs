namespace JobManager.Application.Desktop;

internal sealed class HeadlessWindow : IDesktopWindow
{
    public bool? SystemDark => null;

    public void BringToFront()
    {
        // Without a window there is nothing to bring to the front.
    }

    public void SettingChanged(string key)
    {
        // Without a window no setting changes what is shown.
    }
}
