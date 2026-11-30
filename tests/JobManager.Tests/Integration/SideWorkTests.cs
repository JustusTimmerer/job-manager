using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using JobManager.Application.Contracts;
using JobManager.Tests.Integration.Support;
using JobManager.Tests.Integration.Support.Doubles;
using Microsoft.Extensions.Logging;

namespace JobManager.Tests.Integration;

public sealed class SideWorkTests : IAsyncDisposable
{
    private readonly JobManagerFactory _factory = new();

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task SendCapture_WindowFails_StillAcceptsTheCaptureAndRecordsTheFailure()
    {
        var failure = new InvalidOperationException("The window is gone.");
        _factory.Window.Failure = failure;
        HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await client.PostAsJsonAsync(
            "/api/captures",
            new { company = "Contoso GmbH" },
            Cancellation);

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        using HttpResponseMessage taken = await client.PostAsync("/api/captures/take", null, Cancellation);
        Assert.Equal("Contoso GmbH", (await taken.ReadAsync<JobCapture>(Cancellation)).Company);
        AssertSwallowed(failure);
    }

    [Fact]
    public async Task ImportPendingMail_WindowFails_StillKeepsTheMailPending()
    {
        var failure = new InvalidOperationException("The window is gone.");
        _factory.Window.Failure = failure;
        HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await client.ImportMailAsync(
            MailFiles.Eml("window-fails@contoso-gmbh.example"),
            Cancellation);

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        PendingMailSummaryResponse[] pending =
            await client.GetFromJsonAsync<PendingMailSummaryResponse[]>(
                "/api/mail-captures",
                Cancellation) ?? [];
        Assert.Single(pending);
        AssertSwallowed(failure);
    }

    [Fact]
    public async Task SaveSetting_WindowFails_StillSavesTheSetting()
    {
        var failure = new InvalidOperationException("The window is gone.");
        _factory.Window.Failure = failure;
        HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await client.PutAsJsonAsync("/api/settings/theme", "dark", Cancellation);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Dictionary<string, JsonElement> settings =
            await client.GetFromJsonAsync<Dictionary<string, JsonElement>>(
                "/api/settings",
                Cancellation) ?? [];
        Assert.Equal("\"dark\"", settings["theme"].GetRawText());
        AssertSwallowed(failure);
    }

    private void AssertSwallowed(Exception failure)
    {
        LogEntry entry = Assert.Single(_factory.Logs.Entries, entry => ReferenceEquals(entry.Exception, failure));
        Assert.Equal(LogLevel.Error, entry.Level);
    }
}
