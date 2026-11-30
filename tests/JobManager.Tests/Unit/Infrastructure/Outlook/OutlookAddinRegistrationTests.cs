using System.Reflection;
using System.Runtime.Versioning;
using System.Security.AccessControl;
using System.Security.Principal;
using JobManager.Domain.Desktop;
using JobManager.Domain.SeedWork;
using JobManager.Infrastructure.Outlook;
using Microsoft.Win32;

namespace JobManager.Tests.Unit.Infrastructure.Outlook;

public sealed class OutlookAddinRegistrationTests : IDisposable
{
    private const string ClassId = "{8C3E5A7B-2F4D-4B9A-9E61-5D0C7A1B3F42}";
    private const string ClassKey = @"Software\Classes\CLSID\" + ClassId;
    private const string ServerKey = ClassKey + @"\InprocServer32";
    private const string ProgIdKey = @"Software\Classes\JobManager.OutlookAddin";
    private const string Connect = "JobManager.OutlookAddin.Connect";
    private const string OutlookKey =
        @"Software\Microsoft\Office\Outlook\Addins\JobManager.OutlookAddin";
    private const string ResiliencyKey =
        @"Software\Microsoft\Office\16.0\Outlook\Resiliency\DoNotDisableAddinList";
    private const string OutlookAppPath =
        @"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\OUTLOOK.EXE";
    private const string OfficeOutlookKey =
        @"SOFTWARE\Microsoft\Office\16.0\Outlook";
    private const string ClickToRunKey =
        @"SOFTWARE\Microsoft\Office\ClickToRun\Configuration";

    private readonly string _testKey =
        $@"Software\JobManager.Tests.{Guid.NewGuid():N}";
    private readonly string _folder = Path.Combine(
        Path.GetTempPath(),
        $"jobmanager-addin-{Guid.NewGuid():N}");
    private readonly string _addinFile;
    private readonly OutlookAddinRegistration _registration;
    private readonly List<string> _deniedKeys = [];

    public OutlookAddinRegistrationTests()
    {
        string addinFolder =
            Path.Combine(_folder, "Job Manager ä #1", "OutlookAddin");
        Directory.CreateDirectory(addinFolder);
        _addinFile = Path.Combine(addinFolder, "JobManager.OutlookAddin.dll");
        File.Copy(DomainAssembly.Location, _addinFile);
        _registration = new OutlookAddinRegistration(
            userKeyPrefix: _testKey + @"\",
            machineKeyPrefix: _testKey + @"\Machine\");
    }

    private static Assembly DomainAssembly =>
        typeof(IOutlookAddinRegistration).Assembly;

    public void Dispose()
    {
        if (OperatingSystem.IsWindows())
        {
            foreach (string key in _deniedKeys)
            {
                AllowAgain(key);
            }

            Registry.CurrentUser.DeleteSubKeyTree(
                _testKey,
                throwOnMissingSubKey: false);
        }

        Directory.Delete(_folder, recursive: true);
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void TurnOn_AddinFile_WritesTheValuesOfTheInstallScript()
    {
        SkipUnlessWindows();
        string assembly = DomainAssembly.GetName().FullName;
        string codeBase = "file:///" + _addinFile.Replace('\\', '/');

        _registration.TurnOn(_addinFile);

        Assert.Equal(Connect, Value(ClassKey, string.Empty));
        Assert.Equal("mscoree.dll", Value(ServerKey, string.Empty));
        Assert.Equal("Both", Value(ServerKey, "ThreadingModel"));
        foreach (string server in new[] { ServerKey, ServerKey + @"\1.0.0.0" })
        {
            Assert.Equal(Connect, Value(server, "Class"));
            Assert.Equal(assembly, Value(server, "Assembly"));
            Assert.Equal("v4.0.30319", Value(server, "RuntimeVersion"));
            Assert.Equal(codeBase, Value(server, "CodeBase"));
        }

        Assert.Equal(
            "JobManager.OutlookAddin",
            Value(ClassKey + @"\ProgId", string.Empty));
        Assert.True(KeyExists(
            ClassKey
                + @"\Implemented Categories"
                + @"\{62C8FE65-4EBB-45E7-B440-6E39B2CDBF29}"));
        Assert.Equal(Connect, Value(ProgIdKey, string.Empty));
        Assert.Equal(ClassId, Value(ProgIdKey + @"\CLSID", string.Empty));
        Assert.Equal(3, Value(OutlookKey, "LoadBehavior"));
        Assert.Equal("Job Manager", Value(OutlookKey, "FriendlyName"));
        Assert.Equal(
            "Sends a copy of the selected mail to the Job Manager app.",
            Value(OutlookKey, "Description"));
        Assert.Equal(1, Value(ResiliencyKey, "JobManager.OutlookAddin"));
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void IsOn_NothingRegistered_IsOff()
    {
        SkipUnlessWindows();

        Assert.False(_registration.IsOn());
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void IsOn_AfterTurnOn_IsOn()
    {
        SkipUnlessWindows();

        _registration.TurnOn(_addinFile);

        Assert.True(_registration.IsOn());
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void IsOn_OutlookNoLongerLoadsItAtStart_IsOff()
    {
        SkipUnlessWindows();
        _registration.TurnOn(_addinFile);

        using (RegistryKey outlook = CreateKey(OutlookKey))
        {
            outlook.SetValue("LoadBehavior", 2, RegistryValueKind.DWord);
        }

        Assert.False(_registration.IsOn());
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void TurnOff_AfterTurnOn_RemovesTheKeysAndOnlyItsOwnResiliencyEntry()
    {
        SkipUnlessWindows();
        _registration.TurnOn(_addinFile);
        using (RegistryKey resiliency = CreateKey(ResiliencyKey))
        {
            resiliency.SetValue("Contoso.Addin", 1, RegistryValueKind.DWord);
        }

        _registration.TurnOff();

        Assert.False(_registration.IsOn());
        Assert.False(KeyExists(OutlookKey));
        Assert.False(KeyExists(ProgIdKey));
        Assert.False(KeyExists(ClassKey));
        Assert.Null(Value(ResiliencyKey, "JobManager.OutlookAddin"));
        Assert.Equal(1, Value(ResiliencyKey, "Contoso.Addin"));
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void TurnOff_NothingRegistered_LeavesNothingBehind()
    {
        SkipUnlessWindows();

        _registration.TurnOff();

        Assert.False(KeyExists(OutlookKey));
        Assert.False(KeyExists(ClassKey));
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void TurnOn_WindowsRefusesTheWrite_ThrowsTheRefusalWithItsCause()
    {
        SkipUnlessWindows();
        Deny(_testKey, RegistryRights.CreateSubKey);

        DesktopUnavailableException refusal =
            Assert.Throws<DesktopUnavailableException>(
                () => _registration.TurnOn(_addinFile));

        Assert.Equal(
            DesktopFailures.OutlookAddinRefused().Message,
            refusal.Message);
        Assert.IsType<UnauthorizedAccessException>(refusal.InnerException);
        Assert.False(_registration.IsOn());
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void TurnOff_WindowsRefusesTheDelete_ThrowsTheRefusalWithItsCause()
    {
        SkipUnlessWindows();
        _registration.TurnOn(_addinFile);
        Deny($@"{_testKey}\{OutlookKey}", RegistryRights.Delete);

        DesktopUnavailableException refusal =
            Assert.Throws<DesktopUnavailableException>(_registration.TurnOff);

        Assert.Equal(
            DesktopFailures.OutlookAddinRefused().Message,
            refusal.Message);
        Assert.IsType<UnauthorizedAccessException>(refusal.InnerException);
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void IsSupportedOutlookInstalled_64BitClassicOutlook_IsTrue()
    {
        SkipUnlessWindows();
        SetMachineValue(RegistryView.Registry64, OutlookAppPath, "", "o.exe");
        SetMachineValue(
            RegistryView.Registry64,
            OfficeOutlookKey,
            "Bitness",
            "x64");

        Assert.True(_registration.IsSupportedOutlookInstalled());
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void IsSupportedOutlookInstalled_64BitClickToRunOutlook_IsTrue()
    {
        SkipUnlessWindows();
        SetMachineValue(RegistryView.Registry32, OutlookAppPath, "", "o.exe");
        SetMachineValue(
            RegistryView.Registry64,
            ClickToRunKey,
            "Platform",
            "x64");

        Assert.True(_registration.IsSupportedOutlookInstalled());
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void IsSupportedOutlookInstalled_32BitClassicOutlook_IsFalse()
    {
        SkipUnlessWindows();
        SetMachineValue(RegistryView.Registry32, OutlookAppPath, "", "o.exe");
        SetMachineValue(
            RegistryView.Registry32,
            OfficeOutlookKey,
            "Bitness",
            "x86");
        SetMachineValue(
            RegistryView.Registry64,
            ClickToRunKey,
            "Platform",
            "x86");

        Assert.False(_registration.IsSupportedOutlookInstalled());
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void IsSupportedOutlookInstalled_OfficeWithoutClassicOutlook_IsFalse()
    {
        SkipUnlessWindows();
        SetMachineValue(
            RegistryView.Registry64,
            ClickToRunKey,
            "Platform",
            "x64");

        Assert.False(_registration.IsSupportedOutlookInstalled());
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void IsSupportedOutlookInstalled_OutlookOfTheUserOnly_IsTrue()
    {
        SkipUnlessWindows();
        CreateKey(OutlookAppPath).Dispose();
        SetMachineValue(
            RegistryView.Registry64,
            ClickToRunKey,
            "Platform",
            "x64");

        Assert.True(_registration.IsSupportedOutlookInstalled());
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void FindRegisteredCopy_NothingRegistered_IsNone()
    {
        SkipUnlessWindows();

        Assert.Equal(
            OutlookAddinCopies.None,
            _registration.FindRegisteredCopy(_addinFile));
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void FindRegisteredCopy_AfterTurnOn_IsThisProgram()
    {
        SkipUnlessWindows();
        _registration.TurnOn(_addinFile);

        Assert.Equal(
            OutlookAddinCopies.ThisProgram,
            _registration.FindRegisteredCopy(_addinFile));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [SupportedOSPlatform("windows")]
    public void FindRegisteredCopy_EarlierEscapedCodeBase_IsThisProgram(
        int form)
    {
        SkipUnlessWindows();
        string earlierForm = FileUri.EarlierForms(_addinFile)[form];
        WriteCodeBase(earlierForm.ToUpperInvariant());

        Assert.Equal(
            OutlookAddinCopies.ThisProgram,
            _registration.FindRegisteredCopy(_addinFile));
    }

    [Fact]
    [SupportedOSPlatform("windows")]
    public void FindRegisteredCopy_CodeBaseOfAnotherFolder_IsOtherCopy()
    {
        SkipUnlessWindows();
        WriteCodeBase(
            "file:///C:/Users/anna/AppData/Local/JobManager/OutlookAddin/"
            + "JobManager.OutlookAddin.dll");

        Assert.Equal(
            OutlookAddinCopies.OtherCopy,
            _registration.FindRegisteredCopy(_addinFile));
    }

    private static void SkipUnlessWindows() =>
        Assert.SkipUnless(
            OperatingSystem.IsWindows(),
            "Only Windows has a registry.");

    [SupportedOSPlatform("windows")]
    private RegistryKey CreateKey(string key) =>
        Registry.CurrentUser.CreateSubKey($@"{_testKey}\{key}");

    [SupportedOSPlatform("windows")]
    private object? Value(string key, string name)
    {
        using RegistryKey? found =
            Registry.CurrentUser.OpenSubKey($@"{_testKey}\{key}");
        return found?.GetValue(name);
    }

    [SupportedOSPlatform("windows")]
    private bool KeyExists(string key)
    {
        using RegistryKey? found =
            Registry.CurrentUser.OpenSubKey($@"{_testKey}\{key}");
        return found is not null;
    }

    [SupportedOSPlatform("windows")]
    private void WriteCodeBase(string codeBase)
    {
        using RegistryKey server = CreateKey(ServerKey);
        server.SetValue("CodeBase", codeBase);
    }

    [SupportedOSPlatform("windows")]
    private void SetMachineValue(
        RegistryView view,
        string key,
        string name,
        string value)
    {
        using RegistryKey created = Registry.CurrentUser.CreateSubKey(
            $@"{_testKey}\Machine\{view}\{key}");
        created.SetValue(name, value);
    }

    [SupportedOSPlatform("windows")]
    private static RegistryAccessRule Denial(RegistryRights rights) =>
        new(
            WindowsIdentity.GetCurrent().User!,
            rights,
            AccessControlType.Deny);

    [SupportedOSPlatform("windows")]
    private void Deny(string key, RegistryRights rights)
    {
        using RegistryKey created = Registry.CurrentUser.CreateSubKey(key);
        RegistrySecurity security = created.GetAccessControl();
        security.AddAccessRule(Denial(rights));
        created.SetAccessControl(security);
        _deniedKeys.Add(key);
    }

    [SupportedOSPlatform("windows")]
    private static void AllowAgain(string key)
    {
        using RegistryKey? denied = Registry.CurrentUser.OpenSubKey(
            key,
            RegistryKeyPermissionCheck.ReadWriteSubTree,
            RegistryRights.ReadPermissions | RegistryRights.ChangePermissions);
        if (denied is null)
        {
            return;
        }

        RegistrySecurity security = denied.GetAccessControl();
        security.RemoveAccessRuleAll(Denial(RegistryRights.FullControl));
        denied.SetAccessControl(security);
    }
}
