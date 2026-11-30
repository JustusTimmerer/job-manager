using JobManager.Domain.Desktop;
using Microsoft.Extensions.Hosting;

namespace JobManager.Application.Addins;

// The setup installs the add-in into the program folder, and the desktop host
// makes the program folder its content root.
public sealed class OutlookAddin(
    IOutlookAddinRegistration registration,
    IHostEnvironment host)
{
    public string AddinFile => Path.Combine(
        host.ContentRootPath,
        "OutlookAddin",
        "JobManager.OutlookAddin.dll");

    public string ReadState()
    {
        if (!registration.IsSupported)
        {
            return OutlookAddinStates.UnsupportedSystem;
        }

        if (!File.Exists(AddinFile))
        {
            return OutlookAddinStates.MissingFiles;
        }

        return registration.IsOn()
            ? OutlookAddinStates.On
            : OutlookAddinStates.Off;
    }

    public bool IsSupportedOutlookInstalled() =>
        registration.IsSupportedOutlookInstalled();

    public string FindRegisteredCopy() =>
        registration.FindRegisteredCopy(AddinFile);

    // The uninstaller of the setup lies in the program folder. A build from the
    // README has none.
    public bool IsInstalledBySetup() =>
        Directory.EnumerateFiles(host.ContentRootPath, "unins???.exe").Any();
}
