using System.Net.Http.Json;
using JobManager.Application.Contracts;
using JobManager.Tests.Integration.Support;
using Microsoft.Extensions.Time.Testing;

namespace JobManager.Tests.Integration;

public sealed class ListOrderTests : IAsyncDisposable
{
    private readonly JobManagerFactory _factory =
        new JobManagerFactory().WithClock(
            new FakeTimeProvider(
                new DateTimeOffset(2026, 10, 8, 9, 0, 0, TimeSpan.Zero)));

    private readonly HttpClient _client;

    public ListOrderTests() => _client = _factory.CreateClient();

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task ListApplications_SameStatusChangeTime_ListsTheNewerApplicationFirst()
    {
        long older = await CreateApplicationAsync("Contoso GmbH");
        long newer = await CreateApplicationAsync("Fabrikam AG");

        ApplicationResponse[] applications =
            await _client.GetFromJsonAsync<ApplicationResponse[]>(
                "/api/applications",
                Json.Options,
                Cancellation) ?? [];

        Assert.Equal([newer, older], applications.Select(application => application.Id));
    }

    [Fact]
    public async Task TakeMail_TwoApplicationsWithTheSameScore_SuggestsTheNewerApplicationFirst()
    {
        long older = await CreateApplicationAsync("Contoso GmbH");
        long newer = await CreateApplicationAsync("Contoso AG");
        await _client.SendPendingMailAsync(MailFiles.Eml("same-score@contoso-gmbh.example"), Cancellation);

        using HttpResponseMessage taken = await _client.PostAsync("/api/mail-captures/take", null, Cancellation);

        PendingMailResponse pending = await taken.ReadAsync<PendingMailResponse>(Cancellation);
        Assert.Equal([newer, older], pending.Suggestions.Select(suggestion => suggestion.ApplicationId));
        Assert.Equal(pending.Suggestions[0].Score, pending.Suggestions[1].Score);
    }

    [Fact]
    public async Task GetSettings_KeysSavedInReverseOrder_ListsThemInOrdinalOrder()
    {
        using HttpResponseMessage second = await _client.PutAsJsonAsync("/api/settings/b", 2, Cancellation);
        using HttpResponseMessage first = await _client.PutAsJsonAsync("/api/settings/a", 1, Cancellation);

        string payload = await _client.GetStringAsync("/api/settings", Cancellation);

        Assert.Equal("""{"a":1,"b":2}""", payload);
    }

    [Fact]
    public async Task ListPendingMails_SameDate_ListsThemInArrivalOrder()
    {
        string[] subjects = [.. Enumerable.Range(1, 10).Select(number => $"Mail {number}")];
        foreach (string subject in subjects)
        {
            await _client.SendPendingMailAsync(
                MailFiles.Eml(
                    $"{subject.Replace(' ', '-')}@contoso-gmbh.example",
                    subject: subject),
                Cancellation);
        }

        PendingMailSummaryResponse[] pending =
            await _client.GetFromJsonAsync<PendingMailSummaryResponse[]>(
                "/api/mail-captures",
                Json.Options,
                Cancellation) ?? [];

        Assert.Equal(subjects, pending.Select(mail => mail.Subject));
    }

    private async Task<long> CreateApplicationAsync(string company) =>
        (await _client.CreateApplicationAsync(company, Cancellation))
            .Application.Id;
}
