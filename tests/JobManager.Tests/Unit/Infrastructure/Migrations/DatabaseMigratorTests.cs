using System.Runtime.Versioning;
using JobManager.Infrastructure.Configuration;
using JobManager.Infrastructure.Migrations;
using JobManager.Tests.Support;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Options;

namespace JobManager.Tests.Unit.Infrastructure.Migrations;

public sealed class DatabaseMigratorTests : IDisposable
{
    private const int ShippedVersion = 5;

    private const string RebuildApplications = """
        CREATE TABLE applications_new (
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
            updated_at        TEXT NOT NULL,
            stage             TEXT
        );
        INSERT INTO applications_new SELECT * FROM applications;
        DROP TABLE applications;
        ALTER TABLE applications_new RENAME TO applications;
        """;

    private readonly string _dataFolder = Path.Combine(
        Path.GetTempPath(),
        "jobmanager-tests",
        Guid.NewGuid().ToString("N"));

    public void Dispose()
    {
        SqlitePools.Clear(DatabasePath);
        if (Directory.Exists(_dataFolder))
        {
            Directory.Delete(_dataFolder, recursive: true);
        }
    }

    private string DatabasePath => Path.Combine(_dataFolder, "jobs.db");

    [Fact]
    public void Migrate_EntryThatRebuildsATable_KeepsTheRowsThatReferToIt()
    {
        Migrator().Migrate();
        AddApplicationWithActivityAndHistory();

        Migrator(RebuildApplications).Migrate();

        Assert.Equal((1, 1, 1), (Count("applications"), Count("activities"), Count("status_history")));
        Assert.Equal(ShippedVersion + 1, Scalar("PRAGMA user_version"));
    }

    [Fact]
    public void Migrate_EntryThatLeavesARowWithoutItsParent_RefusesItAndKeepsTheVersion()
    {
        Migrator().Migrate();
        string orphan = """
            INSERT INTO status_history
                (application_id, value, field, changed_at)
            VALUES (999, 'bookmarked', 'status', '2026-10-01 09:00:00+00:00');
            """;

        InvalidOperationException error =
            Assert.Throws<InvalidOperationException>(
                () => Migrator(orphan).Migrate());

        Assert.Contains("status_history", error.Message, StringComparison.Ordinal);
        Assert.Equal((0, ShippedVersion), (Count("status_history"), Scalar("PRAGMA user_version")));
    }

    [Fact]
    [SupportedOSPlatform("linux")]
    public void Migrate_OnLinux_KeepsTheDataFolderAndTheBackupsFromOtherUsers()
    {
        Assert.SkipUnless(
            OperatingSystem.IsLinux(),
            "Only Linux gives a new folder a mode that other users "
                + "can enter.");
        Migrator().Migrate();

        Migrator(RebuildApplications).Migrate();

        UnixFileMode ownerOnly = UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute;
        UnixFileMode dataFolder = File.GetUnixFileMode(_dataFolder);
        UnixFileMode backups = File.GetUnixFileMode(Path.Combine(_dataFolder, "backups"));
        Assert.Equal((ownerOnly, ownerOnly), (dataFolder, backups));
    }

    private DatabaseMigrator Migrator(params string[] addedMigrations)
    {
        IOptions<StorageOptions> storage = Options.Create(new StorageOptions { DataDirectory = _dataFolder });
        DatabaseMigrator shipped = new(storage, TimeProvider.System);
        return addedMigrations.Length == 0
            ? shipped
            : new DatabaseMigrator(
                storage,
                TimeProvider.System,
                [.. ShippedMigrations(), .. addedMigrations]);
    }

    private static IReadOnlyList<string> ShippedMigrations() => DatabaseMigrator.ShippedMigrations;

    private void AddApplicationWithActivityAndHistory() => Execute("""
        INSERT INTO applications
            (company, title, status, status_changed_at, created_at, updated_at)
        VALUES ('Contoso GmbH', 'Developer', 'inprogress',
                '2026-10-01 09:00:00+00:00', '2026-10-01 09:00:00+00:00',
                '2026-10-01 09:00:00+00:00');
        INSERT INTO status_history (application_id, value, field, changed_at)
        VALUES (1, 'inprogress', 'status', '2026-10-01 09:00:00+00:00');
        INSERT INTO activities
            (application_id, kind, starts_at, title, created_at, updated_at)
        VALUES (1, 'note', '2026-10-02 09:00:00+00:00', 'Call back',
                '2026-10-02 09:00:00+00:00', '2026-10-02 09:00:00+00:00');
        """);

    private long Count(string table) => Scalar($"SELECT COUNT(*) FROM {table}");

    private long Scalar(string sql)
    {
        using var connection = new SqliteConnection($"Data Source={DatabasePath};Pooling=False");
        connection.Open();
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = sql;
        return (long)(command.ExecuteScalar() ?? 0L);
    }

    private void Execute(string sql)
    {
        using var connection = new SqliteConnection($"Data Source={DatabasePath};Pooling=False");
        connection.Open();
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = sql;
        command.ExecuteNonQuery();
    }
}
