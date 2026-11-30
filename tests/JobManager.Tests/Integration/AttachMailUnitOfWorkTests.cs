using System.Net;
using System.Net.Http.Json;
using JobManager.Application.Contracts;
using JobManager.Domain.Activities;
using JobManager.Tests.Integration.Support;
using JobManager.Tests.Integration.Support.Doubles;
using Microsoft.Extensions.DependencyInjection;

namespace JobManager.Tests.Integration;

public sealed class AttachMailUnitOfWorkTests : IAsyncDisposable
{
    private readonly JobManagerFactory _factory = new();
    private readonly HttpClient _client;

    public AttachMailUnitOfWorkTests()
    {
        var failure = new InvalidOperationException("The activity cannot be saved.");
        _client = _factory
            .WithServices(services =>
                services.AddScoped<IActivityRepository>(
                    _ => new FailingActivityRepository(failure)))
            .CreateClient();
    }

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task AttachMail_ToNewApplicationWhenTheMailCannotBeSaved_KeepsNoApplicationAndTheMailPending()
    {
        Guid id = await _client.SendPendingMailAsync(MailFiles.Eml("new-fails@contoso-gmbh.example"), Cancellation);

        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            $"/api/mail-captures/{id}/attach",
            new { newCompany = "Contoso GmbH", newTitle = "Developer" },
            Cancellation);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Empty(await _client.GetFromJsonAsync<ApplicationResponse[]>("/api/applications", Cancellation) ?? []);
        PendingMailSummaryResponse[] pending =
            await _client.GetFromJsonAsync<PendingMailSummaryResponse[]>(
                "/api/mail-captures",
                Cancellation) ?? [];
        Assert.Single(pending);
    }

    [Fact]
    public async Task AttachMail_ToExistingApplicationWhenTheMailCannotBeSaved_KeepsTheStatusAndStage()
    {
        long applicationId = (await _client.CreateApplicationAsync("Contoso GmbH", Cancellation)).Application.Id;
        Guid id = await _client.SendPendingMailAsync(
            MailFiles.Eml("existing-fails@contoso-gmbh.example"),
            Cancellation);

        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            $"/api/mail-captures/{id}/attach",
            new { applicationId, status = "inprogress", stage = "interview1" },
            Cancellation);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        ApplicationDetailsResponse details =
            await _client.GetFromJsonAsync<ApplicationDetailsResponse>(
                $"/api/applications/{applicationId}",
                Cancellation) ?? throw new InvalidOperationException(
                    "The application did not come back.");
        Assert.Equal(("bookmarked", null), (details.Application.Status, details.Application.Stage));
        Assert.Single(details.History);
    }
}
