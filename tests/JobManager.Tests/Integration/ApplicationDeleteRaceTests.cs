using System.Net;
using System.Net.Http.Json;
using JobManager.Domain.Applications;
using JobManager.Infrastructure;
using JobManager.Infrastructure.Repositories;
using JobManager.Tests.Integration.Support;
using JobManager.Tests.Integration.Support.Doubles;
using JobManager.Tests.Integration.Support.Races;
using Microsoft.Extensions.DependencyInjection;

namespace JobManager.Tests.Integration;

public sealed class ApplicationDeleteRaceTests : IAsyncDisposable
{
    private readonly JobManagerFactory _factory = new();
    private readonly HttpClient _client;
    private FirstCallerGate _gate = OpenGate();

    public ApplicationDeleteRaceTests() =>
        _client = _factory
            .WithServices(services =>
                services.AddScoped<IJobApplicationRepository>(provider =>
                    new GatedJobApplicationRepository(
                        new JobApplicationRepository(
                            provider.GetRequiredService<JobManagerDbContext>()),
                        _gate)))
            .CreateClient();

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task ChangeStatus_ApplicationDeletedAfterItWasLoaded_ReturnsNotFoundAsTheCheckDoes()
    {
        long applicationId = (await _client.CreateApplicationAsync("Contoso GmbH", Cancellation)).Application.Id;

        using HttpResponseMessage response =
            await WhileTheApplicationIsDeletedAsync(
                applicationId,
                () => _client.PutAsJsonAsync(
                    $"/api/applications/{applicationId}/status",
                    new { status = "inprogress" },
                    Cancellation));

        await response.AssertProblemAsync(
            HttpStatusCode.NotFound,
            $"The application {applicationId} does not exist.",
            Cancellation);
    }

    [Fact]
    public async Task EditApplication_DeletedAfterItWasLoaded_ReturnsNotFoundAsTheCheckDoes()
    {
        long applicationId = (await _client.CreateApplicationAsync("Contoso GmbH", Cancellation)).Application.Id;

        using HttpResponseMessage response =
            await WhileTheApplicationIsDeletedAsync(
                applicationId,
                () => _client.PutAsJsonAsync(
                    $"/api/applications/{applicationId}",
                    new
                    {
                        company = "Contoso AG",
                        title = "Senior .NET Developer",
                        status = "bookmarked",
                    },
                    Cancellation));

        await response.AssertProblemAsync(
            HttpStatusCode.NotFound,
            $"The application {applicationId} does not exist.",
            Cancellation);
    }

    private static FirstCallerGate OpenGate()
    {
        var gate = new FirstCallerGate();
        gate.Open();
        return gate;
    }

    private async Task<HttpResponseMessage> WhileTheApplicationIsDeletedAsync(
        long applicationId,
        Func<Task<HttpResponseMessage>> change)
    {
        _gate = new FirstCallerGate();
        Task<HttpResponseMessage> pending = change();
        await _gate.Reached.WaitAsync(Cancellation);
        using HttpResponseMessage deleted = await _client.DeleteAsync(
            $"/api/applications/{applicationId}",
            Cancellation);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        _gate.Open();
        return await pending;
    }
}
