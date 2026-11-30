using JobManager.Application.Addins;

namespace JobManager.Application.Contracts;

public sealed record OutlookAddinResponse
{
    // One of OutlookAddinStates.
    public required string State { get; init; }

    public required bool SupportedOutlookInstalled { get; init; }

    // One of OutlookAddinCopies.
    public required string RegisteredCopy { get; init; }

    public required bool InstalledBySetup { get; init; }

    public static OutlookAddinResponse From(OutlookAddin addin) =>
        new()
        {
            State = addin.ReadState(),
            SupportedOutlookInstalled = addin.IsSupportedOutlookInstalled(),
            RegisteredCopy = addin.FindRegisteredCopy(),
            InstalledBySetup = addin.IsInstalledBySetup(),
        };
}
