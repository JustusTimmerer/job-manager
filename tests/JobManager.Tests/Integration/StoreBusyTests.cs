using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using JobManager.Tests.Integration.Support;
using Microsoft.Data.Sqlite;

namespace JobManager.Tests.Integration;

public sealed class StoreBusyTests : IAsyncDisposable
{
    private static readonly TimeSpan _lockHeld = TimeSpan.FromMilliseconds(500);

    private readonly JobManagerFactory _factory = new();
    private readonly HttpClient _client;

    public StoreBusyTests() => _client = _factory.CreateClient();

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task SaveSetting_WhileAnotherConnectionReads_WaitsAndSaves()
    {
        using HttpResponseMessage first = await _client.PutAsJsonAsync("/api/settings/theme", "dark", Cancellation);
        Assert.Equal(HttpStatusCode.NoContent, first.StatusCode);

        HttpResponseMessage second = await WhileAnotherConnectionReadsAsync(
            () => _client.PutAsJsonAsync(
                "/api/settings/theme",
                "light",
                Cancellation));

        using (second)
        {
            Assert.Equal(HttpStatusCode.NoContent, second.StatusCode);
        }

        Dictionary<string, JsonElement>? settings =
            await _client.GetFromJsonAsync<Dictionary<string, JsonElement>>(
                "/api/settings",
                Cancellation);
        Assert.Equal("\"light\"", Assert.Single(settings!).Value.GetRawText());
    }

    [Fact]
    public async Task DeleteActivity_WhileAnotherConnectionReads_WaitsAndDeletes()
    {
        long applicationId = (await _client.CreateApplicationAsync("Contoso GmbH", Cancellation)).Application.Id;
        long activityId = (await _client.CreateActivityAsync(
            applicationId,
            new
            {
                kind = "note",
                title = "Call back",
                startsAt = "2030-01-15T10:00:00Z",
            },
            Cancellation)).Id;

        HttpResponseMessage deleted = await WhileAnotherConnectionReadsAsync(
            () => _client.DeleteAsync(
                $"/api/activities/{activityId}",
                Cancellation));

        using (deleted)
        {
            Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        }

        using HttpResponseMessage read = await _client.GetAsync($"/api/activities/{activityId}", Cancellation);
        Assert.Equal(HttpStatusCode.NotFound, read.StatusCode);
    }

    // A read transaction keeps its shared lock until it ends, so the write
    // cannot commit before then.
    private async Task<HttpResponseMessage> WhileAnotherConnectionReadsAsync(
        Func<Task<HttpResponseMessage>> write)
    {
        var options = new SqliteConnectionStringBuilder { DataSource = _factory.DatabasePath, Pooling = false };
        await using var reader = new SqliteConnection(options.ToString());
        await reader.OpenAsync(Cancellation);
        await using SqliteTransaction transaction = reader.BeginTransaction(deferred: true);
        await using SqliteCommand command = reader.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = "SELECT COUNT(*) FROM settings";
        await command.ExecuteScalarAsync(Cancellation);

        Task<HttpResponseMessage> pending = write();
        await Task.Delay(_lockHeld, Cancellation);
        await transaction.RollbackAsync(Cancellation);
        return await pending;
    }
}
