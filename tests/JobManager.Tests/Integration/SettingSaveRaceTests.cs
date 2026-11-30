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
using Microsoft.Extensions.Logging;

namespace JobManager.Tests.Integration;

public sealed class SettingSaveRaceTests : IAsyncDisposable
{
    private readonly JobManagerFactory _factory = new();
    private readonly HttpClient _client;

    public SettingSaveRaceTests()
    {
        var meetingPoint = new MeetingPoint(2);
        _client = _factory
            .WithServices(services =>
                services.AddScoped<ISettingRepository>(provider =>
                    new GatedSettingRepository(
                        new SettingRepository(
                            provider.GetRequiredService<JobManagerDbContext>()),
                        meetingPoint)))
            .CreateClient();
    }

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task SaveSetting_TwoFirstWritesOfOneKeyTogether_BothSucceedAndOneValueStays()
    {
        HttpStatusCode[] statuses = await SaveTwiceTogetherAsync();

        Assert.Equal([HttpStatusCode.NoContent, HttpStatusCode.NoContent], statuses);
        Dictionary<string, JsonElement> settings =
            await _client.GetFromJsonAsync<Dictionary<string, JsonElement>>(
                "/api/settings",
                Cancellation) ?? [];
        Assert.Contains(settings["theme"].GetString(), new[] { "light", "dark" });
    }

    [Fact]
    public async Task SaveSetting_TwoFirstWritesOfOneKeyTogether_LogsNoFailure()
    {
        await SaveTwiceTogetherAsync();

        Assert.DoesNotContain(
            _factory.Logs.Entries,
            entry => entry.Exception is not null
                || entry.Category.StartsWith(
                    "Microsoft.EntityFrameworkCore",
                    StringComparison.Ordinal)
                && entry.Level >= LogLevel.Warning);
    }

    private async Task<HttpStatusCode[]> SaveTwiceTogetherAsync()
    {
        Task<HttpResponseMessage> light = _client.PutAsJsonAsync("/api/settings/theme", "light", Cancellation);
        Task<HttpResponseMessage> dark = _client.PutAsJsonAsync("/api/settings/theme", "dark", Cancellation);
        HttpResponseMessage[] responses = await Task.WhenAll(light, dark);
        HttpStatusCode[] statuses = [.. responses.Select(response => response.StatusCode)];
        foreach (HttpResponseMessage response in responses)
        {
            response.Dispose();
        }

        return statuses;
    }
}
