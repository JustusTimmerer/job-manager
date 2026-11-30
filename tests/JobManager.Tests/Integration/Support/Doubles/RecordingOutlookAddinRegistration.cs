using JobManager.Domain.Desktop;

namespace JobManager.Tests.Integration.Support.Doubles;

// Keeps the registration in memory, so no test registers the add-in for the
// user who runs the tests.
public sealed class RecordingOutlookAddinRegistration : IOutlookAddinRegistration
{
    public bool IsSupported { get; set; } = true;

    public bool SupportedOutlookInstalled { get; set; } = true;

    public string? RegisteredFile { get; set; }

    public int Changes { get; private set; }

    // What Windows answers to a write, for example a refusal by a policy.
    public Exception? Refusal { get; set; }

    public bool IsOn() => RegisteredFile is not null;

    public bool IsSupportedOutlookInstalled() => SupportedOutlookInstalled;

    public string FindRegisteredCopy(string addinFile)
    {
        if (RegisteredFile is null)
        {
            return OutlookAddinCopies.None;
        }

        return string.Equals(
            RegisteredFile,
            addinFile,
            StringComparison.OrdinalIgnoreCase)
            ? OutlookAddinCopies.ThisProgram
            : OutlookAddinCopies.OtherCopy;
    }

    public void TurnOn(string addinFile)
    {
        ThrowRefusal();
        Changes++;
        RegisteredFile = addinFile;
    }

    public void TurnOff()
    {
        ThrowRefusal();
        Changes++;
        RegisteredFile = null;
    }

    private void ThrowRefusal()
    {
        if (Refusal is not null)
        {
            throw Refusal;
        }
    }
}
