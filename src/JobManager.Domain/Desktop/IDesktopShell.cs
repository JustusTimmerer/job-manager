namespace JobManager.Domain.Desktop;

// What the desktop of the user does for the app. Each member throws
// DesktopUnavailableException when the desktop has no program for the request.
public interface IDesktopShell
{
    void OpenLink(Uri link);

    void OpenMailFile(string fileName, byte[] content);
}
