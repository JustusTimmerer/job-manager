using System.Net;
using System.Net.Http.Json;
using JobManager.Application.Contracts;
using JobManager.Domain.Applications;
using JobManager.Infrastructure;
using JobManager.Infrastructure.Repositories;
using JobManager.Tests.Integration.Support;
using JobManager.Tests.Integration.Support.Doubles;
using JobManager.Tests.Integration.Support.Races;
using Microsoft.Extensions.DependencyInjection;

namespace JobManager.Tests.Integration;

public sealed class AttachMailRaceTests : IAsyncDisposable
{
    private const string BeingAttached = "This mail is being attached right now.";

    private readonly FirstCallerGate _gate = new();
    private readonly JobManagerFactory _factory = new();
    private readonly HttpClient _client;

    public AttachMailRaceTests() =>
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
    public async Task AttachMail_SecondAttachWhileTheFirstRuns_IsRefusedAndTheMailIsStoredOnce()
    {
        Guid id = await _client.SendPendingMailAsync(MailFiles.Eml("race@contoso-gmbh.example"), Cancellation);
        Task<HttpResponseMessage> first = AttachToNewApplicationAsync(id);
        await _gate.Reached.WaitAsync(Cancellation);

        using HttpResponseMessage second = await AttachToNewApplicationAsync(id);
        _gate.Open();
        using HttpResponseMessage firstResponse = await first;

        Assert.Equal(HttpStatusCode.OK, firstResponse.StatusCode);
        await second.AssertProblemAsync(HttpStatusCode.Conflict, BeingAttached, Cancellation);
        ApplicationResponse application = Assert.Single(await ListApplicationsAsync());
        ActivityResponse[] activities =
            await _client.GetFromJsonAsync<ActivityResponse[]>(
                $"/api/applications/{application.Id}/activities",
                Json.Options,
                Cancellation) ?? [];
        Assert.Single(activities);
    }

    [Fact]
    public async Task DiscardMail_WhileTheMailIsBeingAttached_IsRefusedAndTheAttachSucceeds()
    {
        Guid id = await _client.SendPendingMailAsync(MailFiles.Eml("discard-race@contoso-gmbh.example"), Cancellation);
        Task<HttpResponseMessage> attach = AttachToNewApplicationAsync(id);
        await _gate.Reached.WaitAsync(Cancellation);

        using HttpResponseMessage discard = await _client.DeleteAsync($"/api/mail-captures/{id}", Cancellation);
        _gate.Open();
        using HttpResponseMessage attachResponse = await attach;

        await discard.AssertProblemAsync(HttpStatusCode.Conflict, BeingAttached, Cancellation);
        Assert.Equal(HttpStatusCode.OK, attachResponse.StatusCode);
        Assert.Single(await ListApplicationsAsync());
    }

    private Task<HttpResponseMessage> AttachToNewApplicationAsync(Guid id) =>
        _client.PostAsJsonAsync(
            $"/api/mail-captures/{id}/attach",
            new { newCompany = "Fabrikam AG", newTitle = "Developer" },
            Cancellation);

    private async Task<ApplicationResponse[]> ListApplicationsAsync() =>
        await _client.GetFromJsonAsync<ApplicationResponse[]>(
            "/api/applications",
            Json.Options,
            Cancellation) ?? [];
}
