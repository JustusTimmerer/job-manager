using JobManager.Infrastructure.Extension;

namespace JobManager.Tests.Unit.Infrastructure.Extension;

public sealed class ExtensionCopyTests : IDisposable
{
    private const string Manifest = "{ \"version\": \"1.0.5.0\" }";

    private const string OlderManifest = "{ \"version\": \"1.0.4.9\" }";

    private readonly string _root = Path.Combine(
        Path.GetTempPath(),
        "jobmanager-tests",
        Guid.NewGuid().ToString("N"));

    private readonly string _source;

    private readonly string _copyDirectory;

    private readonly ExtensionCopy _copy;

    public ExtensionCopyTests()
    {
        _source = Path.Combine(_root, "program", "extension");
        _copyDirectory = Path.Combine(_root, "Documents", "Job Manager", "extension");
        _copy = new ExtensionCopy(_copyDirectory);
        Write(_source, "manifest.json", Manifest);
        Write(_source, Path.Combine("icons", "icon16.png"), "png");
    }

    public void Dispose()
    {
        if (Directory.Exists(_root))
        {
            Directory.Delete(_root, recursive: true);
        }
    }

    [Fact]
    public void Replace_NoCopyYet_CopiesEveryFileAndTheCopyIsCurrent()
    {
        _copy.Replace(_source);

        Assert.Equal(
            Manifest,
            File.ReadAllText(Path.Combine(_copyDirectory, "manifest.json")));
        Assert.Equal(
            "png",
            File.ReadAllText(Path.Combine(_copyDirectory, "icons", "icon16.png")));
        Assert.True(_copy.IsCurrent(_source));
    }

    [Fact]
    public void IsCurrent_NoCopyYet_ReturnsFalse()
    {
        Assert.False(_copy.IsCurrent(_source));
    }

    [Fact]
    public void IsCurrent_FileOfTheSameLengthChanged_ReturnsFalse()
    {
        _copy.Replace(_source);
        Write(_copyDirectory, "manifest.json", OlderManifest);

        Assert.False(_copy.IsCurrent(_source));
    }

    [Fact]
    public void IsCurrent_FileMissingInTheCopy_ReturnsFalse()
    {
        _copy.Replace(_source);
        File.Delete(Path.Combine(_copyDirectory, "icons", "icon16.png"));

        Assert.False(_copy.IsCurrent(_source));
    }

    [Fact]
    public void IsCurrent_FileThatTheSourceDoesNotHave_ReturnsFalse()
    {
        _copy.Replace(_source);
        Write(_copyDirectory, "content.js", "old");

        Assert.False(_copy.IsCurrent(_source));
    }

    [Fact]
    public void Replace_OutdatedCopy_KeepsNoFileThatTheSourceDoesNotHave()
    {
        _copy.Replace(_source);
        Write(_copyDirectory, "content.js", "old");
        Write(_copyDirectory, "manifest.json", OlderManifest);

        _copy.Replace(_source);

        Assert.False(File.Exists(Path.Combine(_copyDirectory, "content.js")));
        Assert.True(_copy.IsCurrent(_source));
    }

    [Fact]
    public void IsCurrent_NoCopyDirectory_ReturnsFalse()
    {
        Assert.False(new ExtensionCopy(null).IsCurrent(_source));
    }

    [Fact]
    public void Replace_NoCopyDirectory_ThrowsInvalidOperationException()
    {
        Assert.Throws<InvalidOperationException>(
            () => new ExtensionCopy(null).Replace(_source));
    }

    [Fact]
    public void InDocuments_FullyQualifiedFolder_ReturnsTheExtensionFolderOfJobManagerInIt()
    {
        string documents = Path.Combine(_root, "Dokumente");

        Assert.Equal(
            Path.Combine(documents, "Job Manager", "extension"),
            ExtensionCopy.InDocuments(documents));
    }

    [Theory]
    [InlineData("")]
    [InlineData("Documents")]
    public void InDocuments_NoFullyQualifiedFolder_ReturnsNull(string documents)
    {
        Assert.Null(ExtensionCopy.InDocuments(documents));
    }

    [Fact]
    public void DefaultDirectory_ThisSystem_IsInTheDocumentsFolderOnLinuxOnly()
    {
        string? expected = OperatingSystem.IsLinux()
            ? Path.Combine(
                Environment.GetFolderPath(
                    Environment.SpecialFolder.MyDocuments,
                    Environment.SpecialFolderOption.DoNotVerify),
                "Job Manager",
                "extension")
            : null;

        Assert.Equal(expected, ExtensionCopy.DefaultDirectory());
    }

    private static void Write(string directory, string file, string content)
    {
        Directory.CreateDirectory(Path.Combine(
            directory,
            Path.GetDirectoryName(file) ?? string.Empty));
        File.WriteAllText(Path.Combine(directory, file), content);
    }
}
