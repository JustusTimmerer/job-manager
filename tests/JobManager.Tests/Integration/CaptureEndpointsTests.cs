using System.Net;
using System.Net.Http.Json;
using JobManager.Application.Concurrency;
using JobManager.Application.Contracts;
using JobManager.Tests.Integration.Support;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace JobManager.Tests.Integration;

public sealed class CaptureEndpointsTests : IAsyncDisposable
{
    private readonly JobManagerFactory _factory = new();
    private readonly HttpClient _client;

    public CaptureEndpointsTests() => _client = _factory.CreateClient();

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task SendCapture_JobAd_IsAcceptedAndBringsWindowToFront()
    {
        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/captures",
            new { company = "Contoso GmbH", title = "Senior .NET Developer" },
            Cancellation);

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        Assert.Equal(1, _factory.Window.BringToFrontCalls);
    }

    [Fact]
    public async Task TakeCapture_SeveralWaiting_ReturnsThemInArrivalOrderThenNoContent()
    {
        using HttpResponseMessage first = await _client.PostAsJsonAsync(
            "/api/captures",
            new
            {
                company = "Contoso GmbH",
                title = "Senior .NET Developer",
                location = "Hamburg",
                url = "https://jobs.example/contoso",
                source = "StepStone",
                employmentType = "Vollzeit",
                salary = "80.000 EUR",
                description = "C# and Azure",
            },
            Cancellation);
        using HttpResponseMessage second = await _client.PostAsJsonAsync(
            "/api/captures",
            new { company = "Fabrikam AG" },
            Cancellation);

        JobCapture taken = await TakeAsync(HttpStatusCode.OK);
        JobCapture next = await TakeAsync(HttpStatusCode.OK);
        using HttpResponseMessage empty = await _client.PostAsync("/api/captures/take", null, Cancellation);

        Assert.Equal(
            new JobCapture
            {
                Company = "Contoso GmbH",
                Title = "Senior .NET Developer",
                Location = "Hamburg",
                Url = "https://jobs.example/contoso",
                Source = "StepStone",
                EmploymentType = "Vollzeit",
                Salary = "80.000 EUR",
                Description = "C# and Azure",
            },
            taken);
        Assert.Equal("Fabrikam AG", next.Company);
        Assert.Equal(HttpStatusCode.NoContent, empty.StatusCode);
    }

    [Fact]
    public async Task TakeCapture_NothingWaiting_ReturnsNoContent()
    {
        using HttpResponseMessage response = await _client.PostAsync("/api/captures/take", null, Cancellation);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    [Fact]
    public async Task Events_Connect_OpensTheStreamBeforeAnyEvent()
    {
        Task<HttpResponseMessage> listening = _client.GetAsync(
            "/api/events",
            HttpCompletionOption.ResponseHeadersRead,
            Cancellation);

        Task first = await Task.WhenAny(
            listening,
            Task.Delay(TimeSpan.FromSeconds(5), Cancellation));

        Assert.Same(listening, first);
        using HttpResponseMessage events = await listening;
        Assert.Equal(HttpStatusCode.OK, events.StatusCode);
        Assert.Equal("text/event-stream", events.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Events_JobAdArrives_SendsCaptureEvent()
    {
        using HttpResponseMessage events =
            await ListenThenSendAsync(async () =>
            {
                using HttpResponseMessage capture =
                    await _client.PostAsJsonAsync(
                        "/api/captures",
                        new { company = "Contoso GmbH" },
                        Cancellation);
            });

        Assert.Equal("text/event-stream", events.Content.Headers.ContentType?.MediaType);
        Assert.Equal(["event: capture", "data: pending"], await ReadEventAfterTheDatabaseEventAsync(events));
    }

    [Fact]
    public async Task Events_MailArrives_SendsMailEvent()
    {
        using HttpResponseMessage events = await ListenThenSendAsync(() =>
            _client.SendPendingMailAsync(
                MailFiles.Eml("event@contoso-gmbh.example"),
                Cancellation));

        Assert.Equal(["event: mail", "data: pending"], await ReadEventAfterTheDatabaseEventAsync(events));
    }

    [Fact]
    public async Task Events_AppStops_EndsTheStreamAndLogsNoError()
    {
        using HttpResponseMessage events = await _client.GetAsync(
            "/api/events",
            HttpCompletionOption.ResponseHeadersRead,
            Cancellation);

        StopApplication();

        string generation = _factory.Services.GetRequiredService<DatabaseGate>().Generation;
        Assert.Equal($"event: database\ndata: {generation}\n\n", await ReadToEndAsync(events));
        await WaitForEventsRequestEndAsync();
        AssertNoErrorLogged();
    }

    [Fact]
    public async Task Events_ClientLeaves_LogsNoError()
    {
        HttpResponseMessage events = await _client.GetAsync(
            "/api/events",
            HttpCompletionOption.ResponseHeadersRead,
            Cancellation);

        events.Dispose();

        await WaitForEventsRequestEndAsync();
        AssertNoErrorLogged();
    }

    private void StopApplication() =>
        _factory.Services
            .GetRequiredService<IHostApplicationLifetime>()
            .StopApplication();

    private static async Task<string> ReadToEndAsync(HttpResponseMessage events)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
        timeout.CancelAfter(TimeSpan.FromSeconds(10));
        return await events.Content.ReadAsStringAsync(timeout.Token);
    }

    // The host logs the end of each request after the endpoint and the
    // exception handler are done with it.
    private async Task WaitForEventsRequestEndAsync()
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
        timeout.CancelAfter(TimeSpan.FromSeconds(10));
        while (!_factory.Logs.Entries.Any(entry =>
            entry.Category == "Microsoft.AspNetCore.Hosting.Diagnostics"
            && entry.Message.StartsWith("Request finished", StringComparison.Ordinal)
            && entry.Message.Contains("/api/events", StringComparison.Ordinal)))
        {
            await Task.Delay(TimeSpan.FromMilliseconds(20), timeout.Token);
        }
    }

    private void AssertNoErrorLogged() =>
        Assert.DoesNotContain(
            _factory.Logs.Entries,
            entry => entry.Level >= LogLevel.Error);

    // Only a listener that already exists gets an event. The listener exists
    // once the headers arrive.
    private async Task<HttpResponseMessage> ListenThenSendAsync(Func<Task> send)
    {
        HttpResponseMessage events = await _client.GetAsync(
            "/api/events",
            HttpCompletionOption.ResponseHeadersRead,
            Cancellation);
        await send();
        return events;
    }

    private static async Task<string[]> ReadEventAfterTheDatabaseEventAsync(
        HttpResponseMessage events)
    {
        using var reader = new StreamReader(await events.Content.ReadAsStreamAsync(Cancellation));
        Assert.Equal("event: database", (await ReadEventAsync(reader))[0]);
        return await ReadEventAsync(reader);
    }

    private static async Task<string[]> ReadEventAsync(StreamReader reader)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
        timeout.CancelAfter(TimeSpan.FromSeconds(10));
        var lines = new List<string>();
        while (await reader.ReadLineAsync(timeout.Token) is { } line)
        {
            if (line.Length == 0 && lines.Count > 0)
            {
                break;
            }

            if (line.Length > 0)
            {
                lines.Add(line);
            }
        }

        return [.. lines];
    }

    private async Task<JobCapture> TakeAsync(HttpStatusCode expected)
    {
        using HttpResponseMessage response = await _client.PostAsync("/api/captures/take", null, Cancellation);
        Assert.Equal(expected, response.StatusCode);
        return await response.ReadAsync<JobCapture>(Cancellation);
    }
}
