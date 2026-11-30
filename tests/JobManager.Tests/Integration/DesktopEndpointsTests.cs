using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using JobManager.Application.Contracts;
using JobManager.Application.SideWork;
using JobManager.Domain.Desktop;
using JobManager.Infrastructure.Extension;
using JobManager.Tests.Integration.Support;
using JobManager.Tests.Integration.Support.Doubles;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace JobManager.Tests.Integration;

public sealed class DesktopEndpointsTests : IAsyncDisposable
{
    private readonly JobManagerFactory _factory = new();
    private readonly HttpClient _client;

    public DesktopEndpointsTests() => _client = _factory.CreateClient();

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    [Fact]
    public async Task ShowWindow_Request_ReturnsNoContentAndBringsWindowToFront()
    {
        using HttpResponseMessage response = await _client.PostAsync(
            "/api/window/show",
            null,
            TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(1, _factory.Window.BringToFrontCalls);
    }

    [Fact]
    public async Task Info_Request_ReturnsDatabasePathInDataFolder()
    {
        using HttpResponseMessage response = await _client.GetAsync(
            "/api/info",
            TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        InfoResponse info = await response.ReadAsync<InfoResponse>(TestContext.Current.CancellationToken);
        Assert.Equal(_factory.DatabasePath, info.DatabasePath);
    }

    [Fact]
    public async Task Info_ProgramFolderWithExtension_ReturnsTheExtensionFolder()
    {
        await using var factory = new JobManagerFactory();
        string programFolder = Path.Combine(factory.DataDirectory, "program");
        string extensionFolder = Path.Combine(programFolder, "extension");
        Directory.CreateDirectory(extensionFolder);
        factory.WithSetting(WebHostDefaults.ContentRootKey, programFolder);

        InfoResponse info = await ReadInfoAsync(factory);

        Assert.Equal(extensionFolder, info.ExtensionDirectory);
    }

    [Fact]
    public async Task Info_ProgramFolderWithoutExtension_ReturnsNoExtensionFolder()
    {
        await using var factory = new JobManagerFactory();
        string programFolder = Path.Combine(factory.DataDirectory, "program");
        Directory.CreateDirectory(programFolder);
        factory.WithSetting(WebHostDefaults.ContentRootKey, programFolder);

        InfoResponse info = await ReadInfoAsync(factory);

        Assert.Null(info.ExtensionDirectory);
    }

    [Fact]
    public async Task Info_CopyOfTheExtensionOutOfDate_ReplacesTheCopyAndReturnsIt()
    {
        await using var factory = new JobManagerFactory();
        string programFolder = Path.Combine(factory.DataDirectory, "program");
        WriteFile(Path.Combine(programFolder, "extension", "manifest.json"), "1.0.5.0");
        string copy = Path.Combine(factory.DataDirectory, "Documents", "Job Manager", "extension");
        WriteFile(Path.Combine(copy, "manifest.json"), "1.0.4.0");
        WriteFile(Path.Combine(copy, "content.js"), "old");
        factory
            .WithSetting(WebHostDefaults.ContentRootKey, programFolder)
            .WithServices(services =>
                services.AddSingleton<IExtensionCopy>(new ExtensionCopy(copy)));

        InfoResponse info = await ReadInfoAsync(factory);

        Assert.Equal(copy, info.ExtensionDirectory);
        Assert.Equal(["manifest.json"], Directory.GetFiles(copy).Select(Path.GetFileName));
        Assert.Equal("1.0.5.0", await File.ReadAllTextAsync(
            Path.Combine(copy, "manifest.json"),
            TestContext.Current.CancellationToken));
    }

    [Fact]
    public async Task Info_CopyOfTheExtensionCurrent_ReturnsTheCopyWithoutCopyingAgain()
    {
        await using var factory = new JobManagerFactory();
        string programFolder = Path.Combine(factory.DataDirectory, "program");
        WriteFile(Path.Combine(programFolder, "extension", "manifest.json"), "1.0.5.0");
        string copy = Path.Combine(factory.DataDirectory, "Documents", "Job Manager", "extension");
        WriteFile(Path.Combine(copy, "manifest.json"), "1.0.5.0");
        factory
            .WithSetting(WebHostDefaults.ContentRootKey, programFolder)
            .WithServices(services =>
                services.AddSingleton<IExtensionCopy>(new ExtensionCopy(copy)));

        InfoResponse info = await ReadInfoAsync(factory);

        Assert.Equal(copy, info.ExtensionDirectory);
        Assert.DoesNotContain(
            factory.Logs.Entries,
            entry => entry.Category == typeof(ExtensionCopier).FullName);
    }

    [Fact]
    public async Task Info_CopyOfTheExtensionFails_StartsAndReturnsTheProgramFolder()
    {
        await using var factory = new JobManagerFactory();
        string programFolder = Path.Combine(factory.DataDirectory, "program");
        WriteFile(Path.Combine(programFolder, "extension", "manifest.json"), "1.0.5.0");
        string blocked = Path.Combine(factory.DataDirectory, "Documents", "Job Manager");
        WriteFile(blocked, "a file, not a folder");
        factory
            .WithSetting(WebHostDefaults.ContentRootKey, programFolder)
            .WithServices(services => services.AddSingleton<IExtensionCopy>(
                new ExtensionCopy(Path.Combine(blocked, "extension"))));

        InfoResponse info = await ReadInfoAsync(factory);

        Assert.Equal(Path.Combine(programFolder, "extension"), info.ExtensionDirectory);
        LogEntry entry = Assert.Single(
            factory.Logs.Entries,
            entry => entry.Category == typeof(ExtensionCopier).FullName
                && entry.Exception is not null);
        Assert.Equal(LogLevel.Error, entry.Level);
        Assert.IsAssignableFrom<IOException>(entry.Exception);
    }

    [Fact]
    public async Task Info_CopyOfTheExtensionCannotBeRead_ReturnsTheProgramFolder()
    {
        await using var factory = new JobManagerFactory();
        string programFolder = Path.Combine(factory.DataDirectory, "program");
        WriteFile(Path.Combine(programFolder, "extension", "manifest.json"), "1.0.5.0");
        string copy = Path.Combine(factory.DataDirectory, "Documents", "Job Manager", "extension");
        factory
            .WithSetting(WebHostDefaults.ContentRootKey, programFolder)
            .WithServices(services => services.AddSingleton<IExtensionCopy>(
                new UnreadableExtensionCopy(copy)));

        InfoResponse first = await ReadInfoAsync(factory);
        InfoResponse second = await ReadInfoAsync(factory);

        Assert.Equal(Path.Combine(programFolder, "extension"), first.ExtensionDirectory);
        Assert.Equal(first, second);
        LogEntry entry = Assert.Single(
            factory.Logs.Entries,
            entry => entry.Exception is UnauthorizedAccessException);
        Assert.Equal(
            (typeof(ExtensionCopier).FullName, LogLevel.Error),
            (entry.Category, entry.Level));
    }

    [Theory]
    [InlineData(true, "true")]
    [InlineData(false, "false")]
    [InlineData(null, "null")]
    public async Task Info_SystemThemeOfTheWindow_ReturnsIt(
        bool? systemDark,
        string expected)
    {
        _factory.Window.SystemDark = systemDark;

        using HttpResponseMessage response = await _client.GetAsync(
            "/api/info",
            TestContext.Current.CancellationToken);

        using var info = JsonDocument.Parse(
            await response.Content.ReadAsStringAsync(
                TestContext.Current.CancellationToken));
        Assert.Equal(
            expected,
            info.RootElement.GetProperty("systemDark").GetRawText());
    }

    [Fact]
    public async Task OpenExternal_WebLink_OpensItInTheBrowser()
    {
        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/open-external",
            new { url = " https://jobs.example/contoso?id=42 " },
            TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal([new Uri("https://jobs.example/contoso?id=42")], _factory.Shell.Links);
    }

    [Fact]
    public async Task OpenExternal_MailAddressLink_OpensItInTheMailProgram()
    {
        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/open-external",
            new { url = "mailto:hr@contoso-gmbh.example?subject=Bewerbung" },
            TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal([new Uri("mailto:hr@contoso-gmbh.example?subject=Bewerbung")], _factory.Shell.Links);
    }

    [Fact]
    public async Task OpenExternal_NoBrowser_ReturnsServiceUnavailableWithTheMessage()
    {
        _factory.Shell.Failure = DesktopFailures.NoBrowser();

        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/open-external",
            new { url = "https://jobs.example/contoso" },
            TestContext.Current.CancellationToken);

        await response.AssertProblemAsync(
            HttpStatusCode.ServiceUnavailable,
            "The default browser could not be opened.",
            TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task OpenExternal_NoBrowser_IsLoggedOnceAtInformation()
    {
        _factory.Shell.Failure = DesktopFailures.NoBrowser();

        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/open-external",
            new { url = "https://jobs.example/contoso" },
            TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        LogEntry entry = Assert.Single(
            _factory.Logs.Entries,
            entry => entry.Message.Contains(
                "DesktopUnavailableException",
                StringComparison.Ordinal));
        Assert.Equal(LogLevel.Information, entry.Level);
    }

    [Theory]
    [InlineData("file:///etc/passwd")]
    [InlineData("javascript:alert(1)")]
    [InlineData("tel:+494012345")]
    [InlineData("/api/info")]
    public async Task OpenExternal_LinkThatIsNotWebOrMail_IsRefused(string url)
    {
        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/open-external",
            new OpenExternalRequest { Url = url },
            TestContext.Current.CancellationToken);

        await response.AssertInvalidFieldAsync("url", TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task OpenExternal_LinkOfOnlySpaces_IsRefused()
    {
        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Post,
            "/api/open-external",
            """{"url":"   "}""",
            TestContext.Current.CancellationToken);

        await response.AssertInvalidFieldAsync("url", TestContext.Current.CancellationToken);
    }

    [Theory]
    [InlineData("""{}""")]
    [InlineData("""{"url":null}""")]
    public async Task OpenExternal_NoLink_ReturnsBadRequest(string body)
    {
        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Post,
            "/api/open-external",
            body,
            TestContext.Current.CancellationToken);

        await response.AssertUnreadableAsync(TestContext.Current.CancellationToken);
    }

    private static void WriteFile(string path, string content)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path) ?? string.Empty);
        File.WriteAllText(path, content);
    }

    private static async Task<InfoResponse> ReadInfoAsync(JobManagerFactory factory)
    {
        using HttpClient client = factory.CreateClient();
        using HttpResponseMessage response = await client.GetAsync(
            "/api/info",
            TestContext.Current.CancellationToken);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.ReadAsync<InfoResponse>(TestContext.Current.CancellationToken);
    }
}
