using System.Reflection;
using System.Runtime.Versioning;
using System.Security;
using JobManager.Domain.Desktop;
using Microsoft.Win32;

namespace JobManager.Infrastructure.Outlook;

// The keys and values of outlook\install.ps1 and of the Windows setup, under
// HKEY_CURRENT_USER. The tests pass prefixes, so they never register the
// add-in for the user who runs them, and they read their own copy of
// HKEY_LOCAL_MACHINE.
internal sealed class OutlookAddinRegistration(
    string userKeyPrefix,
    string? machineKeyPrefix)
    : IOutlookAddinRegistration
{
    private const string ClassId = "{8C3E5A7B-2F4D-4B9A-9E61-5D0C7A1B3F42}";
    private const string ProgId = "JobManager.OutlookAddin";
    private const string ClassName = "JobManager.OutlookAddin.Connect";
    private const string RuntimeVersion = "v4.0.30319";

    // The AssemblyVersion that JobManager.OutlookAddin.csproj pins.
    private const string AddinVersion = "1.0.0.0";
    private const string AddinCategory = "{62C8FE65-4EBB-45E7-B440-6E39B2CDBF29}";
    private const string ClassKey = @"Software\Classes\CLSID\" + ClassId;
    private const string ServerKey = ClassKey + @"\InprocServer32";
    private const string ProgIdKey = @"Software\Classes\" + ProgId;
    private const string OutlookKey =
        @"Software\Microsoft\Office\Outlook\Addins\" + ProgId;
    private const string ResiliencyKey =
        @"Software\Microsoft\Office\16.0\Outlook\Resiliency\DoNotDisableAddinList";
    private const int LoadAtStart = 3;
    private const string OutlookAppPath =
        @"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\OUTLOOK.EXE";
    private const string OfficeOutlookKey =
        @"SOFTWARE\Microsoft\Office\16.0\Outlook";
    private const string ClickToRunKey =
        @"SOFTWARE\Microsoft\Office\ClickToRun\Configuration";
    private const string Bits64 = "x64";

    public bool IsSupported => OperatingSystem.IsWindows();

    // Classic Outlook registers OUTLOOK.EXE under App Paths, and the new
    // Outlook does not. The setup uses the same rule.
    public bool IsSupportedOutlookInstalled()
    {
        if (!OperatingSystem.IsWindows())
        {
            return false;
        }

        bool classicOutlook =
            MachineKeyExists(RegistryView.Registry64, OutlookAppPath)
            || MachineKeyExists(RegistryView.Registry32, OutlookAppPath)
            || UserKeyExists(OutlookAppPath);
        return classicOutlook
            && (MachineValue(OfficeOutlookKey, "Bitness") is Bits64
                || MachineValue(ClickToRunKey, "Platform") is Bits64);
    }

    public bool IsOn()
    {
        if (!OperatingSystem.IsWindows())
        {
            return false;
        }

        using RegistryKey? outlook =
            Registry.CurrentUser.OpenSubKey(userKeyPrefix + OutlookKey);
        return outlook?.GetValue("LoadBehavior") is LoadAtStart;
    }

    // The setup compares in the same way (IsRegistrationOf).
    public string FindRegisteredCopy(string addinFile)
    {
        if (!OperatingSystem.IsWindows())
        {
            return OutlookAddinCopies.None;
        }

        using RegistryKey? server =
            Registry.CurrentUser.OpenSubKey(userKeyPrefix + ServerKey);
        if (server?.GetValue("CodeBase") is not string codeBase)
        {
            return OutlookAddinCopies.None;
        }

        string[] forms =
            [FileUri.FromPath(addinFile), .. FileUri.EarlierForms(addinFile)];
        return forms.Any(form =>
            string.Equals(form, codeBase, StringComparison.OrdinalIgnoreCase))
            ? OutlookAddinCopies.ThisProgram
            : OutlookAddinCopies.OtherCopy;
    }

    // The Outlook key comes last, so an interrupted write never looks like an
    // add-in that is on.
    public void TurnOn(string addinFile)
    {
        if (!OperatingSystem.IsWindows())
        {
            throw new PlatformNotSupportedException(
                "The Outlook add-in exists only on Windows.");
        }

        string assembly = AssemblyName.GetAssemblyName(addinFile).FullName;
        string codeBase = FileUri.FromPath(addinFile);
        try
        {
            Register(assembly, codeBase);
        }
        catch (Exception exception) when (IsRefusal(exception))
        {
            throw DesktopFailures.OutlookAddinRefused(exception);
        }
    }

    [SupportedOSPlatform("windows")]
    private void Register(string assembly, string codeBase)
    {
        using (RegistryKey classKey = CreateKey(ClassKey))
        {
            classKey.SetValue(string.Empty, ClassName);
        }

        string[] serverKeys = [ServerKey, $@"{ServerKey}\{AddinVersion}"];
        foreach (string key in serverKeys)
        {
            using RegistryKey server = CreateKey(key);
            server.SetValue("Class", ClassName);
            server.SetValue("Assembly", assembly);
            server.SetValue("RuntimeVersion", RuntimeVersion);
            server.SetValue("CodeBase", codeBase);
        }

        using (RegistryKey server = CreateKey(ServerKey))
        {
            server.SetValue(string.Empty, "mscoree.dll");
            server.SetValue("ThreadingModel", "Both");
        }

        SetDefaultValue($@"{ClassKey}\ProgId", ProgId);
        CreateKey($@"{ClassKey}\Implemented Categories\{AddinCategory}")
            .Dispose();
        SetDefaultValue(ProgIdKey, ClassName);
        SetDefaultValue($@"{ProgIdKey}\CLSID", ClassId);

        // Outlook turns off an add-in that starts slowly, and the first start
        // of .NET can be slow.
        using (RegistryKey resiliency = CreateKey(ResiliencyKey))
        {
            resiliency.SetValue(ProgId, 1, RegistryValueKind.DWord);
        }

        using RegistryKey outlook = CreateKey(OutlookKey);
        outlook.SetValue("FriendlyName", "Job Manager");
        outlook.SetValue(
            "Description",
            "Sends a copy of the selected mail to the Job Manager app.");
        outlook.SetValue("LoadBehavior", LoadAtStart, RegistryValueKind.DWord);
    }

    // The keys and the value of outlook\uninstall.ps1, the Outlook key first.
    public void TurnOff()
    {
        if (!OperatingSystem.IsWindows())
        {
            throw new PlatformNotSupportedException(
                "The Outlook add-in exists only on Windows.");
        }

        try
        {
            Unregister();
        }
        catch (Exception exception) when (IsRefusal(exception))
        {
            throw DesktopFailures.OutlookAddinRefused(exception);
        }
    }

    // Windows can refuse a change, for example through a policy. The two
    // catches translate it at the edge of the operating system.
    private static bool IsRefusal(Exception exception) =>
        exception is UnauthorizedAccessException
            or SecurityException
            or IOException;

    [SupportedOSPlatform("windows")]
    private void Unregister()
    {
        string[] keys = [OutlookKey, ProgIdKey, ClassKey];
        foreach (string key in keys)
        {
            Registry.CurrentUser.DeleteSubKeyTree(
                userKeyPrefix + key,
                throwOnMissingSubKey: false);
        }

        using RegistryKey? resiliency = Registry.CurrentUser.OpenSubKey(
            userKeyPrefix + ResiliencyKey,
            writable: true);
        resiliency?.DeleteValue(ProgId, throwOnMissingValue: false);
    }

    [SupportedOSPlatform("windows")]
    private RegistryKey? OpenMachineKey(RegistryView view, string key)
    {
        if (machineKeyPrefix is not null)
        {
            return Registry.CurrentUser.OpenSubKey(
                $@"{machineKeyPrefix}{view}\{key}");
        }

        using var machine =
            RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, view);
        return machine.OpenSubKey(key);
    }

    [SupportedOSPlatform("windows")]
    private bool MachineKeyExists(RegistryView view, string key)
    {
        using RegistryKey? found = OpenMachineKey(view, key);
        return found is not null;
    }

    [SupportedOSPlatform("windows")]
    private object? MachineValue(string key, string name)
    {
        using RegistryKey? found = OpenMachineKey(RegistryView.Registry64, key);
        return found?.GetValue(name);
    }

    [SupportedOSPlatform("windows")]
    private bool UserKeyExists(string key)
    {
        using RegistryKey? found =
            Registry.CurrentUser.OpenSubKey(userKeyPrefix + key);
        return found is not null;
    }

    [SupportedOSPlatform("windows")]
    private RegistryKey CreateKey(string key) =>
        Registry.CurrentUser.CreateSubKey(userKeyPrefix + key);

    [SupportedOSPlatform("windows")]
    private void SetDefaultValue(string key, string value)
    {
        using RegistryKey created = CreateKey(key);
        created.SetValue(string.Empty, value);
    }
}
