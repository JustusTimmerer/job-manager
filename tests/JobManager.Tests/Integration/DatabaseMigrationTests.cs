using System.Net;
using System.Text.Json;
using JobManager.Application.Contracts;
using JobManager.Infrastructure.Migrations;
using JobManager.Tests.Integration.Support;
using Microsoft.Data.Sqlite;

namespace JobManager.Tests.Integration;

public sealed class DatabaseMigrationTests
{
    private const int CurrentVersion = 5;

    private const string VersionOneSchema = """
        CREATE TABLE applications (
            id                INTEGER PRIMARY KEY AUTOINCREMENT,
            company           TEXT NOT NULL,
            title             TEXT NOT NULL,
            location          TEXT,
            url               TEXT,
            source            TEXT,
            employment_type   TEXT,
            salary            TEXT,
            description       TEXT,
            notes             TEXT,
            status            TEXT NOT NULL,
            applied_on        TEXT,
            status_changed_at TEXT NOT NULL,
            created_at        TEXT NOT NULL,
            updated_at        TEXT NOT NULL
        );

        CREATE TABLE status_history (
            id             INTEGER PRIMARY KEY AUTOINCREMENT,
            application_id INTEGER NOT NULL
                REFERENCES applications(id) ON DELETE CASCADE,
            status         TEXT NOT NULL,
            changed_at     TEXT NOT NULL
        );

        CREATE INDEX ix_status_history_application
            ON status_history(application_id);

        INSERT INTO applications
            (company, title, status, status_changed_at, created_at, updated_at)
        VALUES ('Contoso GmbH', 'Developer', 'interview1',
                '2026-10-01 09:00:00+00:00', '2026-09-20 09:00:00+00:00',
                '2026-10-01 09:00:00+00:00');

        INSERT INTO status_history (application_id, status, changed_at)
        VALUES (1, 'applied', '2026-09-20 09:00:00+00:00'),
               (1, 'interview1', '2026-10-01 09:00:00+00:00');

        PRAGMA user_version = 1;
        """;

    private const string VersionFourSettings = """
        INSERT INTO settings (key, value, updated_at)
        VALUES ('ownEmailAddresses', '["alex@example.com"]',
                '2026-10-07 15:54:54+02:00'),
               ('theme', '"dark"', '2026-10-07 15:54:54+02:00');

        PRAGMA user_version = 4;
        """;

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Startup_NoDataFolder_CreatesDatabaseAtCurrentVersionWithoutBackup()
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await client.GetAsync("/api/applications", Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(CurrentVersion, ReadVersion(factory.DatabasePath));
        Assert.False(Directory.Exists(Path.Combine(factory.DataDirectory, "backups")));
    }

    [Fact]
    public async Task Startup_DatabaseOfVersionOne_BacksItUpAndMigratesTheData()
    {
        await using var factory = new JobManagerFactory();
        Directory.CreateDirectory(factory.DataDirectory);
        Execute(factory.DatabasePath, VersionOneSchema);
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await client.GetAsync("/api/applications/1", Cancellation);

        ApplicationDetailsResponse details = await response.ReadAsync<ApplicationDetailsResponse>(Cancellation);
        Assert.Equal(("inprogress", null), (details.Application.Status, details.Application.Stage));
        Assert.Equal(
            [("status", "applied"), ("status", "interview1")],
            details.History.Select(entry => (entry.Field, entry.Value)));
        Assert.Equal(CurrentVersion, ReadVersion(factory.DatabasePath));
        string backup = Assert.Single(Directory.GetFiles(Path.Combine(factory.DataDirectory, "backups")));
        Assert.StartsWith("jobs-v1-", Path.GetFileName(backup), StringComparison.Ordinal);
        Assert.Equal(1, ReadVersion(backup));
    }

    [Fact]
    public async Task Startup_DatabaseOfVersionFourWithOwnAddresses_DeletesThemAndKeepsTheOtherSettings()
    {
        await using var factory = new JobManagerFactory();
        Directory.CreateDirectory(factory.DataDirectory);
        Execute(
            factory.DatabasePath,
            string.Join(
                Environment.NewLine,
                [.. DatabaseMigrator.ShippedMigrations.Take(4), VersionFourSettings]));
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await client.GetAsync("/api/settings", Cancellation);

        Dictionary<string, JsonElement> settings =
            await response.ReadAsync<Dictionary<string, JsonElement>>(Cancellation);
        Assert.Equal(["theme"], settings.Keys);
        Assert.Equal(CurrentVersion, ReadVersion(factory.DatabasePath));
        string backup = Assert.Single(Directory.GetFiles(Path.Combine(factory.DataDirectory, "backups")));
        Assert.StartsWith("jobs-v4-", Path.GetFileName(backup), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Startup_DatabaseOfNewerVersion_RefusesToStart()
    {
        await using var factory = new JobManagerFactory();
        Directory.CreateDirectory(factory.DataDirectory);
        Execute(factory.DatabasePath, "PRAGMA user_version = 99;");

        InvalidOperationException error = Assert.Throws<InvalidOperationException>(() => factory.CreateClient());

        Assert.Contains("schema version 99", error.Message, StringComparison.Ordinal);
        Assert.Equal(99, ReadVersion(factory.DatabasePath));
    }

    private static void Execute(string databasePath, string sql)
    {
        using var connection = new SqliteConnection($"Data Source={databasePath};Pooling=False");
        connection.Open();
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = sql;
        command.ExecuteNonQuery();
    }

    private static long ReadVersion(string databasePath)
    {
        using var connection = new SqliteConnection($"Data Source={databasePath};Mode=ReadOnly;Pooling=False");
        connection.Open();
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = "PRAGMA user_version";
        return (long)(command.ExecuteScalar() ?? 0L);
    }
}
