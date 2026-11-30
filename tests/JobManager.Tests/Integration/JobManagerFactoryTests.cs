using JobManager.Tests.Integration.Support;
using JobManager.Tests.Integration.Support.Doubles;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace JobManager.Tests.Integration;

public sealed class JobManagerFactoryTests : IDisposable
{
    private readonly string _otherFolder = Path.Combine(
        Path.GetTempPath(),
        "jobmanager-tests",
        Guid.NewGuid().ToString("N"));

    public JobManagerFactoryTests() => Directory.CreateDirectory(_otherFolder);

    private string OtherConnectionString => new SqliteConnectionStringBuilder
    {
        DataSource = Path.Combine(_otherFolder, "other.db"),
    }.ToString();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public void Dispose()
    {
        using (var connection = new SqliteConnection(OtherConnectionString))
        {
            SqliteConnection.ClearPool(connection);
        }

        Directory.Delete(_otherFolder, recursive: true);
    }

    [Fact]
    public async Task DisposeAsync_AnotherDatabaseHasAnIdlePooledConnection_LeavesThatConnectionOpen()
    {
        Execute("CREATE TEMP TABLE marker (id INTEGER)");
        var factory = new JobManagerFactory();
        using (HttpClient client = factory.CreateClient())
        {
            using HttpResponseMessage response = await client.GetAsync("/api/info", Cancellation);
        }

        await factory.DisposeAsync();

        Assert.Equal(0L, Execute("SELECT count(*) FROM temp.marker"));
    }

    [Fact]
    public async Task CreateClient_DefaultHost_LogsOnlyToTheRecordingProvider()
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();

        string providers = string.Join(
            ", ",
            factory.Services
                .GetServices<ILoggerProvider>()
                .Select(provider => provider.GetType().Name));
        Assert.True(
            providers == nameof(RecordingLoggerProvider),
            $"The test host logs to: {providers}");
    }

    private long Execute(string sql)
    {
        using var connection = new SqliteConnection(OtherConnectionString);
        connection.Open();
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = sql;
        return command.ExecuteScalar() is long count ? count : 0L;
    }
}
