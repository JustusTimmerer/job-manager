namespace JobManager.Domain.Desktop;

// Whether Outlook loads the add-in at its next start. With MissingFiles, the
// app can only turn off the registration of this program. With
// UnsupportedSystem, it can do neither.
public static class OutlookAddinStates
{
    public const string On = "on";
    public const string Off = "off";
    public const string MissingFiles = "missingFiles";
    public const string UnsupportedSystem = "unsupportedSystem";
}
