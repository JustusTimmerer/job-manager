using System.Text.Json;
using System.Text.RegularExpressions;

namespace JobManager.Tests.Unit.Versioning;

public sealed partial class ProductVersionTests
{
    [Theory]
    [InlineData("extension")]
    [InlineData("thunderbird")]
    public void Manifest_Version_EqualsTheVersionOfTheApp(string folder)
    {
        string root = FindRepositoryRoot();
        string appVersion = ReadAppVersion(root);
        string manifestVersion = ReadManifestVersion(root, folder);

        Assert.True(
            appVersion == manifestVersion,
            $"The app is version {appVersion}, but {folder}/manifest.json is "
            + $"{manifestVersion}. Raise <Version> in Directory.Build.props "
            + $"and \"version\" in {folder}/manifest.json to the same number.");
    }

    private static string ReadAppVersion(string root)
    {
        string props = File.ReadAllText(
            Path.Combine(root, "Directory.Build.props"));
        Match match = VersionElement().Match(props);

        Assert.True(match.Success, "Directory.Build.props has no <Version>.");
        return match.Groups["version"].Value;
    }

    private static string ReadManifestVersion(string root, string folder)
    {
        string manifest = File.ReadAllText(
            Path.Combine(root, folder, "manifest.json"));
        using var document = JsonDocument.Parse(manifest);
        bool found = document.RootElement.TryGetProperty(
            "version", out JsonElement version);

        Assert.True(
            found && version.ValueKind == JsonValueKind.String,
            $"{folder}/manifest.json has no \"version\" text.");
        return version.GetString()!;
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

    [GeneratedRegex(@"<Version>\s*(?<version>[^<\s]+)\s*</Version>")]
    private static partial Regex VersionElement();
}
