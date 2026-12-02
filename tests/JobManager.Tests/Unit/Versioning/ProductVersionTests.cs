using System.Text.Json;
using System.Xml.Linq;

namespace JobManager.Tests.Unit.Versioning;

public sealed class ProductVersionTests
{
    [Theory]
    [InlineData("extension/manifest.json")]
    [InlineData("firefox/VERSION")]
    [InlineData("thunderbird/manifest.json")]
    [InlineData("outlook/JobManager.OutlookAddin/JobManager.OutlookAddin.csproj")]
    public void AddonVersion_MatchesTheAppApiMajor(string versionFile)
    {
        string root = FindRepositoryRoot();
        Version desktop = ReadProjectVersion(Path.Combine(root, "Directory.Build.props"));
        string path = Path.Combine(root, versionFile);
        Version addon = Path.GetExtension(path) switch
        {
            ".json" => ReadManifestVersion(path),
            ".csproj" => ReadProjectVersion(path),
            _ => Version.Parse(File.ReadAllText(path).Trim()),
        };

        Assert.True(addon.Revision >= 0, $"{versionFile} must have a four-part version.");
        Assert.Equal(desktop.Major, addon.Major);
    }

    private static Version ReadProjectVersion(string path) =>
        Version.Parse(XDocument.Load(path).Descendants("Version").Single().Value);

    private static Version ReadManifestVersion(string path)
    {
        using var manifest = JsonDocument.Parse(File.ReadAllText(path));
        return Version.Parse(manifest.RootElement.GetProperty("version").GetString()!);
    }

    private static string FindRepositoryRoot()
    {
        var folder = new DirectoryInfo(AppContext.BaseDirectory);

        while (folder is not null
            && !File.Exists(
                Path.Combine(folder.FullName, "Directory.Build.props")))
        {
            folder = folder.Parent;
        }

        Assert.NotNull(folder);
        return folder.FullName;
    }
}
