using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using JobManager.Domain.Settings;
using JobManager.Infrastructure;
using JobManager.Infrastructure.Repositories;
using JobManager.Tests.Integration.Support;
using JobManager.Tests.Integration.Support.Doubles;
using JobManager.Tests.Integration.Support.Races;
using Microsoft.Extensions.DependencyInjection;

namespace JobManager.Tests.Integration;

public sealed class SettingLastWriteTests : IAsyncDisposable
{
    private readonly JobManagerFactory _factory = new();
    private readonly FirstCallerGate _gate = new();
    private readonly HttpClient _client;

    public SettingLastWriteTests()
    {
        _client = _factory
            .WithServices(services =>
                services.AddScoped<ISettingRepository>(provider =>
                    new HeldSettingRepository(
                        new SettingRepository(
                            provider.GetRequiredService<JobManagerDbContext>()),
                        _gate)))
            .CreateClient();
    }

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task SaveSetting_FirstWriterOfANewKeySavesAfterTheSecond_KeepsTheValueSavedLast()
    {
        Task<HttpResponseMessage> first = _client.PutAsJsonAsync("/api/settings/theme", "light", Cancellation);
        await _gate.Reached.WaitAsync(Cancellation);
        using HttpResponseMessage second = await _client.PutAsJsonAsync("/api/settings/theme", "dark", Cancellation);
        _gate.Open();
        using HttpResponseMessage firstAnswer = await first;

        Assert.Equal(
            (HttpStatusCode.NoContent, HttpStatusCode.NoContent),
            (firstAnswer.StatusCode, second.StatusCode));
        Dictionary<string, JsonElement> settings =
            await _client.GetFromJsonAsync<Dictionary<string, JsonElement>>(
                "/api/settings",
                Cancellation) ?? [];
        Assert.Equal("light", settings["theme"].GetString());
    }
}
