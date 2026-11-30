namespace JobManager.Domain.Desktop;

// Whose add-in the registration loads: the add-in next to this program, or
// another copy, for example of outlook\install.ps1.
public static class OutlookAddinCopies
{
    public const string None = "none";
    public const string ThisProgram = "thisProgram";
    public const string OtherCopy = "otherCopy";
}
