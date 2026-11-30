using JobManager.Application.Desktop;

namespace JobManager.Desktop;

// The API exists before the window, so requests reach the window through this
// relay once it is attached. A server without a window program never attaches
// one.
internal sealed class WindowRelay : IDesktopWindow
{
    public const string ThemeSettingKey = "theme";

    private volatile Attachment? _attachment;

    public bool? SystemDark => _attachment?.Channel.SystemDark;

    public void Attach(WindowChannel channel, Func<string?> themeSetting) =>
        _attachment = new Attachment(channel, themeSetting);

    public void BringToFront() => _attachment?.Channel.SendShow();

    public void SettingChanged(string key)
    {
        if (key == ThemeSettingKey && _attachment is { } attachment)
        {
            attachment.Channel.SendTheme(attachment.ThemeSetting());
        }
    }

    private sealed record Attachment(
        WindowChannel Channel,
        Func<string?> ThemeSetting);
}
