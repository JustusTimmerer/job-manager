using System.Net;
using System.Net.Http.Json;
using JobManager.Application.Contracts;
using JobManager.Domain.Desktop;
using JobManager.Domain.UserBoundary;
using JobManager.Tests.Integration.Support;
using JobManager.Tests.Integration.Support.Doubles;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Logging;

namespace JobManager.Tests.Integration;

public sealed class OutlookAddinEndpointsTests : IAsyncDisposable
{
    private const string OtherCopy =
        @"C:\Users\anna\AppData\Local\JobManager\OutlookAddin\"
        + "JobManager.OutlookAddin.dll";

    private readonly JobManagerFactory _factory = new();
    private readonly string _programFolder;
    private readonly string _addinFolder;
    private readonly string _addinFile;

    public OutlookAddinEndpointsTests()
    {
        _programFolder = Path.Combine(_factory.DataDirectory, "program");
        _addinFolder = Path.Combine(_programFolder, "OutlookAddin");
        _addinFile = Path.Combine(_addinFolder, "JobManager.OutlookAddin.dll");
        Directory.CreateDirectory(_programFolder);
        _factory.WithSetting(WebHostDefaults.ContentRootKey, _programFolder);
    }

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    private RecordingOutlookAddinRegistration Registration => _factory.OutlookAddin;

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    [Fact]
    public async Task ReadState_AddinNextToTheProgramNotRegistered_ReturnsOff()
    {
        InstallAddinFiles();

        OutlookAddinResponse addin = await ReadStateAsync();

        Assert.Equal(OutlookAddinStates.Off, addin.State);
    }

    [Fact]
    public async Task ReadState_AddinNextToTheProgramRegistered_ReturnsOn()
    {
        InstallAddinFiles();
        Registration.RegisteredFile = _addinFile;

        OutlookAddinResponse addin = await ReadStateAsync();

        Assert.Equal(OutlookAddinStates.On, addin.State);
        Assert.Equal(OutlookAddinCopies.ThisProgram, addin.RegisteredCopy);
    }

    [Fact]
    public async Task ReadState_AnotherCopyOn_ReportsTheOtherCopy()
    {
        InstallAddinFiles();
        Registration.RegisteredFile = OtherCopy;

        OutlookAddinResponse addin = await ReadStateAsync();

        Assert.Equal(OutlookAddinStates.On, addin.State);
        Assert.Equal(OutlookAddinCopies.OtherCopy, addin.RegisteredCopy);
    }

    [Fact]
    public async Task ReadState_MissingFilesAndAnotherCopy_ReportsTheOtherCopy()
    {
        Registration.RegisteredFile = OtherCopy;

        OutlookAddinResponse addin = await ReadStateAsync();

        Assert.Equal(OutlookAddinStates.MissingFiles, addin.State);
        Assert.Equal(OutlookAddinCopies.OtherCopy, addin.RegisteredCopy);
    }

    [Fact]
    public async Task ReadState_MissingFilesWithoutRegistration_ReportsNone()
    {
        OutlookAddinResponse addin = await ReadStateAsync();

        Assert.Equal(OutlookAddinStates.MissingFiles, addin.State);
        Assert.Equal(OutlookAddinCopies.None, addin.RegisteredCopy);
        Assert.False(addin.InstalledBySetup);
    }

    [Fact]
    public async Task ReadState_UninstallerOfTheSetup_ReportsInstalledBySetup()
    {
        await File.WriteAllBytesAsync(
            Path.Combine(_programFolder, "unins000.exe"),
            [],
            Cancellation);

        OutlookAddinResponse addin = await ReadStateAsync();

        Assert.Equal(OutlookAddinStates.MissingFiles, addin.State);
        Assert.True(addin.InstalledBySetup);
    }

    [Fact]
    public async Task ReadState_UnsupportedSystem_ReturnsUnsupportedSystem()
    {
        InstallAddinFiles();
        Registration.IsSupported = false;

        OutlookAddinResponse addin = await ReadStateAsync();

        Assert.Equal(OutlookAddinStates.UnsupportedSystem, addin.State);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ReadState_SupportedOutlook_IsReportedNextToTheState(
        bool installed)
    {
        InstallAddinFiles();
        Registration.SupportedOutlookInstalled = installed;

        OutlookAddinResponse addin = await ReadStateAsync();

        Assert.Equal(OutlookAddinStates.Off, addin.State);
        Assert.Equal(installed, addin.SupportedOutlookInstalled);
    }

    [Fact]
    public async Task Switch_WithoutSupportedOutlook_SwitchesAndSaysSo()
    {
        InstallAddinFiles();
        Registration.SupportedOutlookInstalled = false;
        using HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await SwitchAsync(client, on: true);

        OutlookAddinResponse answer =
            await response.ReadAsync<OutlookAddinResponse>(Cancellation);
        Assert.Equal(OutlookAddinStates.On, answer.State);
        Assert.False(answer.SupportedOutlookInstalled);
    }

    [Fact]
    public async Task Switch_OnWhileOff_RegistersTheAddinNextToTheProgram()
    {
        InstallAddinFiles();
        using HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await SwitchAsync(client, on: true);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        OutlookAddinResponse answer =
            await response.ReadAsync<OutlookAddinResponse>(Cancellation);
        Assert.Equal(OutlookAddinStates.On, answer.State);
        Assert.Equal(_addinFile, Registration.RegisteredFile);
        Assert.Equal(OutlookAddinStates.On, (await ReadStateAsync(client)).State);
    }

    [Fact]
    public async Task Switch_OffWhileOn_RemovesTheRegistration()
    {
        InstallAddinFiles();
        Registration.RegisteredFile = _addinFile;
        using HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await SwitchAsync(client, on: false);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        OutlookAddinResponse answer =
            await response.ReadAsync<OutlookAddinResponse>(Cancellation);
        Assert.Equal(OutlookAddinStates.Off, answer.State);
        Assert.Null(Registration.RegisteredFile);
        Assert.Equal(OutlookAddinStates.Off, (await ReadStateAsync(client)).State);
    }

    [Fact]
    public async Task Switch_OnWithMissingFiles_IsRefusedAndChangesNothing()
    {
        using HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await SwitchAsync(client, on: true);

        await response.AssertProblemAsync(
            HttpStatusCode.ServiceUnavailable,
            DesktopFailures.OutlookAddinMissingFiles().Message,
            Cancellation);
        Assert.Equal(0, Registration.Changes);
    }

    [Fact]
    public async Task Switch_OffWithMissingFilesAndAnotherCopy_IsRefused()
    {
        Registration.RegisteredFile = OtherCopy;
        using HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await SwitchAsync(client, on: false);

        await response.AssertProblemAsync(
            HttpStatusCode.ServiceUnavailable,
            DesktopFailures.OutlookAddinMissingFiles().Message,
            Cancellation);
        Assert.Equal(0, Registration.Changes);
        Assert.Equal(OtherCopy, Registration.RegisteredFile);
    }

    [Fact]
    public async Task Switch_OffWithAnotherCopy_IsRefusedAndChangesNothing()
    {
        InstallAddinFiles();
        Registration.RegisteredFile = OtherCopy;
        using HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await SwitchAsync(client, on: false);

        await response.AssertProblemAsync(
            HttpStatusCode.ServiceUnavailable,
            DesktopFailures.OutlookAddinOtherCopy().Message,
            Cancellation);
        Assert.Equal(0, Registration.Changes);
    }

    [Fact]
    public async Task Switch_OnWithAnotherCopy_ReplacesIt()
    {
        InstallAddinFiles();
        Registration.RegisteredFile = OtherCopy;
        using HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await SwitchAsync(client, on: true);

        OutlookAddinResponse answer =
            await response.ReadAsync<OutlookAddinResponse>(Cancellation);
        Assert.Equal(OutlookAddinStates.On, answer.State);
        Assert.Equal(OutlookAddinCopies.ThisProgram, answer.RegisteredCopy);
        Assert.Equal(_addinFile, Registration.RegisteredFile);
    }

    [Fact]
    public async Task Switch_OffWithMissingFiles_RemovesTheRegistration()
    {
        Registration.RegisteredFile = Path.Combine(
            _programFolder,
            "OutlookAddin",
            "JobManager.OutlookAddin.dll");
        using HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await SwitchAsync(client, on: false);

        OutlookAddinResponse answer =
            await response.ReadAsync<OutlookAddinResponse>(Cancellation);
        Assert.Equal(OutlookAddinStates.MissingFiles, answer.State);
        Assert.Equal(OutlookAddinCopies.None, answer.RegisteredCopy);
        Assert.Null(Registration.RegisteredFile);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Switch_UnsupportedSystem_IsRefusedAndChangesNothing(bool on)
    {
        InstallAddinFiles();
        Registration.IsSupported = false;
        using HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await SwitchAsync(client, on);

        await response.AssertProblemAsync(
            HttpStatusCode.ServiceUnavailable,
            DesktopFailures.OutlookAddinUnsupportedSystem().Message,
            Cancellation);
        Assert.Equal(0, Registration.Changes);
    }

    [Theory]
    [InlineData(OutlookAddinStates.MissingFiles, true)]
    [InlineData(OutlookAddinStates.UnsupportedSystem, true)]
    [InlineData(OutlookAddinCopies.OtherCopy, false)]
    public async Task Switch_RefusalThatTheUIPrevents_IsLoggedOnceAtWarning(
        string refusal,
        bool on)
    {
        if (refusal == OutlookAddinStates.UnsupportedSystem)
        {
            InstallAddinFiles();
            Registration.IsSupported = false;
        }

        if (refusal == OutlookAddinCopies.OtherCopy)
        {
            InstallAddinFiles();
            Registration.RegisteredFile = OtherCopy;
        }

        using HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await SwitchAsync(client, on);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        LogEntry entry = Assert.Single(
            _factory.Logs.Entries,
            entry => entry.Message.Contains(
                "DesktopUnavailableException",
                StringComparison.Ordinal));
        Assert.Equal(LogLevel.Warning, entry.Level);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Switch_WindowsRefuses_ReturnsTheReasonAtInformation(
        bool on)
    {
        InstallAddinFiles();
        Registration.Refusal = DesktopFailures.OutlookAddinRefused(
            new UnauthorizedAccessException("Access is denied."));
        using HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await SwitchAsync(client, on);

        await response.AssertProblemAsync(
            HttpStatusCode.ServiceUnavailable,
            DesktopFailures.OutlookAddinRefused().Message,
            Cancellation);
        LogEntry entry = Assert.Single(
            _factory.Logs.Entries,
            entry => entry.Message.Contains(
                "DesktopUnavailableException",
                StringComparison.Ordinal));
        Assert.Equal(LogLevel.Information, entry.Level);
    }

    [Theory]
    [InlineData("""{}""")]
    [InlineData("""{"on":null}""")]
    [InlineData("""{"on":"yes"}""")]
    public async Task Switch_NoOnOrOff_ReturnsBadRequestAndChangesNothing(string body)
    {
        InstallAddinFiles();
        using HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await client.SendJsonAsync(
            HttpMethod.Put,
            "/api/outlook-addin",
            body,
            Cancellation);

        await response.AssertUnreadableAsync(Cancellation);
        Assert.Equal(0, Registration.Changes);
    }

    [Theory]
    [InlineData("chrome-extension://abcdefghijklmnopabcdefghijklmnop")]
    [InlineData("https://evil.example")]
    public async Task Switch_FromAnOriginOtherThanTheUI_IsForbiddenAndChangesNothing(string origin)
    {
        InstallAddinFiles();
        using HttpClient client = _factory.CreateClient();
        using var request = new HttpRequestMessage(
            HttpMethod.Put,
            "/api/outlook-addin")
        {
            Content = JsonContent.Create(new OutlookAddinRequest { On = true }),
        };
        request.Headers.Add("Origin", origin);

        using HttpResponseMessage response = await client.SendAsync(request, Cancellation);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(0, Registration.Changes);
    }

    [Fact]
    public async Task Switch_FromAProcessOfAnotherUser_IsForbiddenAndChangesNothing()
    {
        InstallAddinFiles();
        _factory.Owners.OwnUser = false;
        using HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await SwitchAsync(client, on: true);

        await response.AssertProblemAsync(
            HttpStatusCode.Forbidden,
            UserBoundaryFailures.OtherUser().Message,
            Cancellation);
        Assert.Equal(0, Registration.Changes);
    }

    private void InstallAddinFiles()
    {
        Directory.CreateDirectory(_addinFolder);
        File.WriteAllBytes(_addinFile, []);
    }

    private async Task<OutlookAddinResponse> ReadStateAsync()
    {
        using HttpClient client = _factory.CreateClient();
        return await ReadStateAsync(client);
    }

    private static async Task<OutlookAddinResponse> ReadStateAsync(HttpClient client)
    {
        using HttpResponseMessage response = await client.GetAsync(
            "/api/outlook-addin",
            Cancellation);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.ReadAsync<OutlookAddinResponse>(Cancellation);
    }

    private static Task<HttpResponseMessage> SwitchAsync(
        HttpClient client,
        bool on) =>
        client.PutAsJsonAsync(
            "/api/outlook-addin",
            new OutlookAddinRequest { On = on },
            Cancellation);
}
