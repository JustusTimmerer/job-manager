using JobManager.Application.Addins;
using JobManager.Application.Contracts;
using JobManager.Domain.Desktop;

namespace JobManager.Application.Commands;

public sealed class SwitchOutlookAddinHandler(
    OutlookAddin addin,
    IOutlookAddinRegistration registration)
{
    public Task<OutlookAddinResponse> HandleAsync(
        bool on,
        CancellationToken cancellationToken)
    {
        string state = addin.ReadState();
        if (state == OutlookAddinStates.UnsupportedSystem)
        {
            throw DesktopFailures.OutlookAddinUnsupportedSystem();
        }

        if (on)
        {
            if (state == OutlookAddinStates.MissingFiles)
            {
                throw DesktopFailures.OutlookAddinMissingFiles();
            }

            registration.TurnOn(addin.AddinFile);
        }
        else
        {
            TurnOff(state);
        }

        return Task.FromResult(OutlookAddinResponse.From(addin));
    }

    // Settings removes only the registration of this program, so a dev
    // instance or a build from the README never removes another copy.
    private void TurnOff(string state)
    {
        string found = addin.FindRegisteredCopy();
        if (state == OutlookAddinStates.MissingFiles
            && found != OutlookAddinCopies.ThisProgram)
        {
            throw DesktopFailures.OutlookAddinMissingFiles();
        }

        if (found == OutlookAddinCopies.OtherCopy)
        {
            throw DesktopFailures.OutlookAddinOtherCopy();
        }

        registration.TurnOff();
    }
}
