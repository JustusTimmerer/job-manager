using System.Net;
using System.Net.Http.Json;
using JobManager.Domain.Activities;
using JobManager.Infrastructure;
using JobManager.Infrastructure.Repositories;
using JobManager.Tests.Integration.Support;
using JobManager.Tests.Integration.Support.Doubles;
using JobManager.Tests.Integration.Support.Races;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace JobManager.Tests.Integration;

public sealed class ActivityCreateRaceTests : IAsyncDisposable
{
    private readonly FirstCallerGate _gate = new();
    private readonly JobManagerFactory _factory = new();
    private readonly HttpClient _client;

    public ActivityCreateRaceTests() =>
        _client = _factory
            .WithServices(services =>
                services.AddScoped<IActivityRepository>(provider =>
                    new GatedActivityRepository(
                        new ActivityRepository(
                            provider.GetRequiredService<JobManagerDbContext>()),
                        _gate)))
            .CreateClient();

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task CreateActivity_ApplicationDeletedAfterTheCheck_ReturnsNotFoundAsTheCheckDoes()
    {
        long applicationId = await CreateApplicationAsync();

        using HttpResponseMessage response = await CreateActivityWhileTheApplicationIsDeletedAsync(applicationId);

        await response.AssertProblemAsync(
            HttpStatusCode.NotFound,
            $"The application {applicationId} does not exist.",
            Cancellation);
    }

    [Fact]
    public async Task CreateActivity_ApplicationDeletedAfterTheCheck_LogsTheRefusalOnceAtInformation()
    {
        long applicationId = await CreateApplicationAsync();

        using HttpResponseMessage response = await CreateActivityWhileTheApplicationIsDeletedAsync(applicationId);

        Assert.DoesNotContain(
            _factory.Logs.Entries,
            entry => entry.Exception is not null
                || entry.Category.StartsWith(
                    "Microsoft.EntityFrameworkCore",
                    StringComparison.Ordinal)
                && entry.Level >= LogLevel.Warning);
        LogEntry entry = Assert.Single(
            _factory.Logs.Entries,
            entry => entry.Message.Contains(
                $"The application {applicationId} does not exist.",
                StringComparison.Ordinal));
        Assert.Equal(LogLevel.Information, entry.Level);
    }

    private async Task<long> CreateApplicationAsync() =>
        (await _client.CreateApplicationAsync("Contoso GmbH", Cancellation))
            .Application.Id;

    private async Task<HttpResponseMessage> CreateActivityWhileTheApplicationIsDeletedAsync(long applicationId)
    {
        Task<HttpResponseMessage> create = _client.PostAsJsonAsync(
            $"/api/applications/{applicationId}/activities",
            new
            {
                kind = "note",
                startsAt = "2030-01-15T10:00:00Z",
                title = "Call back",
            },
            Cancellation);
        await _gate.Reached.WaitAsync(Cancellation);
        using HttpResponseMessage deleted = await _client.DeleteAsync(
            $"/api/applications/{applicationId}",
            Cancellation);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        _gate.Open();
        return await create;
    }
}
