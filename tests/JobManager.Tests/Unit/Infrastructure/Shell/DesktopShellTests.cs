using System.Runtime.Versioning;
using System.Text;
using JobManager.Infrastructure.Configuration;
using JobManager.Infrastructure.Shell;
using Microsoft.Extensions.Options;

namespace JobManager.Tests.Unit.Infrastructure.Shell;

public sealed class DesktopShellTests : IDisposable
{
    private static readonly byte[] _mail = Encoding.UTF8.GetBytes("From: anna@contoso-gmbh.example\r\n\r\nHallo");

    private readonly string _dataFolder = Path.Combine(
        Path.GetTempPath(),
        "jobmanager-tests",
        Guid.NewGuid().ToString("N"));

    private readonly DesktopShell _shell;

    public DesktopShellTests() =>
        _shell = new DesktopShell(
            Options.Create(new StorageOptions { DataDirectory = _dataFolder }));

    public void Dispose()
    {
        if (Directory.Exists(_dataFolder))
        {
            Directory.Delete(_dataFolder, recursive: true);
        }
    }

    [Fact]
    public void WriteCopy_Mail_WritesItIntoTheDataFolderUnderItsName()
    {
        string path = _shell.WriteCopy("Termin.eml", _mail);

        Assert.StartsWith(Path.Combine(_dataFolder, "mail-copies"), path, StringComparison.Ordinal);
        Assert.Equal("Termin.eml", Path.GetFileName(path));
        Assert.Equal(_mail, File.ReadAllBytes(path));
    }

    [Fact]
    public void WriteCopy_CopyStillOpenInTheMailProgram_ReturnsTheCopyWithoutWritingIt()
    {
        string path = _shell.WriteCopy("Termin.eml", _mail);
        using var mailProgram = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);

        string again = _shell.WriteCopy("Termin.eml", _mail);

        Assert.Equal(path, again);
        Assert.Equal(_mail, File.ReadAllBytes(again));
    }

    [Fact]
    public void WriteCopy_OtherMailOfTheSameNameAndLength_OpensTheOtherMail()
    {
        byte[] otherMail = Encoding.UTF8.GetBytes("From: anna@contoso-gmbh.example\r\n\r\nHello");
        _shell.WriteCopy("Termin.eml", _mail);

        string path = _shell.WriteCopy("Termin.eml", otherMail);

        Assert.Equal(otherMail, File.ReadAllBytes(path));
    }

    [Fact]
    public void OpenLink_LinkThatIsNotAWebLink_IsRefusedWithoutStartingAProcess()
    {
        var link = new Uri(Path.Combine(_dataFolder, "missing.html"));

        Assert.Throws<ArgumentException>(() => _shell.OpenLink(link));
    }

    [Fact]
    public void OpenLink_PhoneLink_IsRefusedWithoutStartingAProcess()
    {
        var link = new Uri("tel:+494012345");

        Assert.Throws<ArgumentException>(() => _shell.OpenLink(link));
    }

    [Fact]
    public void WriteCopy_StoredNameWithCharactersWindowsRefuses_WritesTheCopy()
    {
        string path = _shell.WriteCopy("Re: Termin?.eml", _mail);

        Assert.Equal("Re Termin.eml", Path.GetFileName(path));
        Assert.Equal(_mail, File.ReadAllBytes(path));
    }

    [Fact]
    public void WriteCopy_NameIsAReservedDeviceName_WritesAFileThatOpens()
    {
        string path = _shell.WriteCopy("CON.eml", _mail);

        Assert.Equal("_CON.eml", Path.GetFileName(path));
        Assert.Equal(_mail, File.ReadAllBytes(path));
    }

    [Theory]
    [InlineData("CONIN$.eml")]
    [InlineData("CONOUT$.eml")]
    public void WriteCopy_NameIsAConsoleDeviceName_WritesAFileThatOpens(string fileName)
    {
        string path = _shell.WriteCopy(fileName, _mail);

        Assert.Equal($"_{fileName}", Path.GetFileName(path));
        Assert.Equal(_mail, File.ReadAllBytes(path));
    }

    [Fact]
    [SupportedOSPlatform("linux")]
    public void WriteCopy_OnLinux_KeepsTheCopiesFromOtherUsers()
    {
        Assert.SkipUnless(OperatingSystem.IsLinux(), "Only Linux shares a folder of the copies between users.");

        _shell.WriteCopy("Termin.eml", _mail);

        UnixFileMode mode = File.GetUnixFileMode(Path.Combine(_dataFolder, "mail-copies"));
        Assert.Equal(UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute, mode);
    }
}
