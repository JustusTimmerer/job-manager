namespace JobManager.Domain.Desktop;

// The registration of the Outlook add-in for the user who runs the app.
// Outlook reads it when it starts. Only Windows has such a registration.
public interface IOutlookAddinRegistration
{
    bool IsSupported { get; }

    // 64-bit classic Outlook of Office 16, the only Outlook that loads the
    // add-in.
    bool IsSupportedOutlookInstalled();

    bool IsOn();

    // One of OutlookAddinCopies, by the CodeBase of the registration.
    string FindRegisteredCopy(string addinFile);

    void TurnOn(string addinFile);

    void TurnOff();
}
