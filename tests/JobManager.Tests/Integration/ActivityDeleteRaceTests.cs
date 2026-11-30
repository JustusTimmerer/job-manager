using System.Net;
using System.Net.Http.Json;
using JobManager.Application.Contracts;
using JobManager.Domain.Activities;
using JobManager.Infrastructure;
using JobManager.Infrastructure.Repositories;
using JobManager.Tests.Integration.Support;
using JobManager.Tests.Integration.Support.Doubles;
using JobManager.Tests.Integration.Support.Races;
using Microsoft.Extensions.DependencyInjection;

namespace JobManager.Tests.Integration;

public sealed class ActivityDeleteRaceTests : IAsyncDisposable
{
    private readonly JobManagerFactory _factory = new();
    private readonly HttpClient _client;
    private FirstCallerGate _gate = OpenGate();

    public ActivityDeleteRaceTests() =>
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
    public async Task SetDone_ActivityDeletedAfterItWasLoaded_ReturnsNotFoundAsTheCheckDoes()
    {
        long activityId = await CreateNoteAsync();

        using HttpResponseMessage response =
            await WhileTheActivityIsDeletedAsync(
                activityId,
                () => _client.PutAsJsonAsync(
                    $"/api/activities/{activityId}/done",
                    new { done = true },
                    Cancellation));

        await response.AssertProblemAsync(
            HttpStatusCode.NotFound,
            $"The activity {activityId} does not exist.",
            Cancellation);
    }

    [Fact]
    public async Task DeleteActivity_DeletedByAnotherCallerAfterItWasLoaded_ReturnsNotFoundAsTheCheckDoes()
    {
        long activityId = await CreateNoteAsync();

        using HttpResponseMessage response =
            await WhileTheActivityIsDeletedAsync(
                activityId,
                () => _client.DeleteAsync(
                    $"/api/activities/{activityId}",
                    Cancellation));

        await response.AssertProblemAsync(
            HttpStatusCode.NotFound,
            $"The activity {activityId} does not exist.",
            Cancellation);
    }

    private static FirstCallerGate OpenGate()
    {
        var gate = new FirstCallerGate();
        gate.Open();
        return gate;
    }

    private async Task<long> CreateNoteAsync()
    {
        long applicationId = (await _client.CreateApplicationAsync("Contoso GmbH", Cancellation)).Application.Id;
        ActivityResponse activity = await _client.CreateActivityAsync(
            applicationId,
            new
            {
                kind = "note",
                title = "Call back",
                startsAt = "2030-01-15T10:00:00Z",
            },
            Cancellation);
        return activity.Id;
    }

    private async Task<HttpResponseMessage> WhileTheActivityIsDeletedAsync(
        long activityId,
        Func<Task<HttpResponseMessage>> change)
    {
        _gate = new FirstCallerGate();
        Task<HttpResponseMessage> pending = change();
        await _gate.Reached.WaitAsync(Cancellation);
        using HttpResponseMessage deleted = await _client.DeleteAsync($"/api/activities/{activityId}", Cancellation);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        _gate.Open();
        return await pending;
    }
}
