using System.Net;
using System.Net.Http.Json;
using JobManager.Domain.SeedWork;
using JobManager.Domain.Settings;
using JobManager.Tests.Integration.Support;
using JobManager.Tests.Integration.Support.Doubles;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace JobManager.Tests.Integration;

public sealed class ProblemResponseTests : IAsyncDisposable
{
    private const string ProblemJson = "application/problem+json";

    private readonly JobManagerFactory _factory = new();

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task UnreadableBody_MalformedJson_ReturnsBadRequestProblemWithoutTypeNames()
    {
        HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await client.SendJsonAsync(
            HttpMethod.Post,
            "/api/applications",
            """{"company":""",
            Cancellation);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(ProblemJson, response.Content.Headers.ContentType?.MediaType);
        string body = await response.Content.ReadAsStringAsync(Cancellation);
        ProblemDetails problem = await response.ReadAsync<ProblemDetails>(Cancellation);
        Assert.Equal(400, problem.Status);
        Assert.False(string.IsNullOrWhiteSpace(problem.Detail));
        Assert.DoesNotContain("Input", body, StringComparison.Ordinal);
        Assert.DoesNotContain("Request ", body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task UnboundQuery_CalendarWithoutRange_ReturnsBadRequestProblem()
    {
        HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await client.GetAsync("/api/calendar", Cancellation);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(ProblemJson, response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(400, (await response.ReadAsync<ProblemDetails>(Cancellation)).Status);
    }

    [Fact]
    public async Task UnexpectedException_DuringWrite_ReturnsServerErrorWithoutInternalDetail()
    {
        var failure = new InvalidOperationException("internal state 7f3a");
        HttpClient client = FailingSettings(failure).CreateClient();

        using HttpResponseMessage response = await client.PutAsJsonAsync("/api/settings/theme", "dark", Cancellation);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal(ProblemJson, response.Content.Headers.ContentType?.MediaType);
        string body = await response.Content.ReadAsStringAsync(Cancellation);
        Assert.DoesNotContain("7f3a", body, StringComparison.Ordinal);
        Assert.DoesNotContain(nameof(InvalidOperationException), body, StringComparison.Ordinal);
        Assert.DoesNotContain(" at ", body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task UnexpectedException_DuringWrite_IsLoggedOnceAtError()
    {
        var failure = new InvalidOperationException("internal state 9c1d");
        HttpClient client = FailingSettings(failure).CreateClient();

        using HttpResponseMessage response = await client.PutAsJsonAsync("/api/settings/theme", "dark", Cancellation);

        LogEntry entry = Assert.Single(_factory.Logs.Entries, entry => ReferenceEquals(entry.Exception, failure));
        Assert.Equal(LogLevel.Error, entry.Level);
    }

    [Fact]
    public async Task StoreConflict_DuringWrite_ReturnsConflictProblemWithTheMessage()
    {
        var conflict = new ConflictException("The data changed while it was saved. Reload it and try again.");
        HttpClient client = FailingSettings(conflict).CreateClient();

        using HttpResponseMessage response = await client.PutAsJsonAsync("/api/settings/theme", "dark", Cancellation);

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal(ProblemJson, response.Content.Headers.ContentType?.MediaType);
        ProblemDetails problem = await response.ReadAsync<ProblemDetails>(Cancellation);
        Assert.Equal((409, conflict.Message), (problem.Status, problem.Detail));
    }

    [Fact]
    public async Task StoreConflict_DuringWrite_IsLoggedOnceAtInformation()
    {
        var conflict = new ConflictException("Conflict 4b2e while saving.");
        HttpClient client = FailingSettings(conflict).CreateClient();

        using HttpResponseMessage response = await client.PutAsJsonAsync("/api/settings/theme", "dark", Cancellation);

        LogEntry entry = Assert.Single(
            _factory.Logs.Entries,
            entry => entry.Message.Contains("4b2e", StringComparison.Ordinal));
        Assert.Equal(LogLevel.Information, entry.Level);
        Assert.DoesNotContain(_factory.Logs.Entries, entry => ReferenceEquals(entry.Exception, conflict));
    }

    [Fact]
    public async Task InvalidRequest_InputTheClientDoesNotCheck_IsLoggedOnceAtInformation()
    {
        HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await client.PostAsJsonAsync(
            "/api/applications",
            new { company = "   ", title = "Developer" },
            Cancellation);

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        LogEntry entry = Assert.Single(
            _factory.Logs.Entries,
            entry => entry.Message.Contains(
                "Company is required.",
                StringComparison.Ordinal));
        Assert.Equal(LogLevel.Information, entry.Level);
    }

    [Fact]
    public async Task InvalidRequest_InputTheClientPrevents_IsLoggedOnceAtWarning()
    {
        HttpClient client = _factory.CreateClient();
        long id = (await client.CreateApplicationAsync("Contoso GmbH", Cancellation)).Application.Id;

        using HttpResponseMessage response = await client.PutAsJsonAsync(
            $"/api/applications/{id}/status",
            new { status = "hired" },
            Cancellation);

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        LogEntry entry = Assert.Single(
            _factory.Logs.Entries,
            entry => entry.Message.Contains(
                "Unknown status.",
                StringComparison.Ordinal));
        Assert.Equal(LogLevel.Warning, entry.Level);
    }

    [Fact]
    public async Task UnreadableBody_MalformedJson_IsLoggedOnceAtWarning()
    {
        HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await client.SendJsonAsync(
            HttpMethod.Post,
            "/api/applications",
            """{"company":""",
            Cancellation);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        LogEntry entry = Assert.Single(
            _factory.Logs.Entries,
            entry => entry.Message.Contains(
                "BadHttpRequestException",
                StringComparison.Ordinal));
        Assert.Equal(LogLevel.Warning, entry.Level);
    }

    private JobManagerFactory FailingSettings(Exception failure) =>
        _factory.WithServices(services =>
            services.AddScoped<ISettingRepository>(_ =>
                new FailingSettingRepository(failure)));
}
