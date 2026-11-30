using JobManager.Domain.SeedWork;

namespace JobManager.Domain.Desktop;

public static class DesktopFailures
{
    public static DesktopUnavailableException NoBrowser(
        Exception? cause = null) =>
        new("The default browser could not be opened.", cause);

    public static DesktopUnavailableException NoMailProgramToWrite(
        Exception? cause = null) =>
        new("No mail program is set up to write to this address.", cause);

    public static DesktopUnavailableException NoMailProgram(
        Exception? cause = null) =>
        new(
            "No program is set up to open this mail file. "
                + "Use Save to keep a copy.",
            cause);

    // The UI offers no Turn on without the add-in files.
    public static DesktopUnavailableException OutlookAddinMissingFiles() =>
        new(
            "This copy of Job Manager has no Outlook add-in next to the "
                + "program. Run the setup of Job Manager again. For a build "
                + "from the README, install the add-in with "
                + @"outlook\install.ps1.",
            clientPreventsIt: true);

    // The UI offers no Turn off for another copy.
    public static DesktopUnavailableException OutlookAddinOtherCopy() =>
        new(
            "Another copy of the Outlook add-in is registered, for example "
                + @"from outlook\install.ps1. Job Manager leaves it as it is.",
            clientPreventsIt: true);

    // The UI offers no switch on another system.
    public static DesktopUnavailableException OutlookAddinUnsupportedSystem() =>
        new(
            "The Outlook add-in works only on Windows.",
            clientPreventsIt: true);

    public static DesktopUnavailableException OutlookAddinRefused(
        Exception? cause = null) =>
        new(
            "Windows refused to change the registration of the add-in. A "
                + "policy of the computer can block such a change.",
            cause);
}
