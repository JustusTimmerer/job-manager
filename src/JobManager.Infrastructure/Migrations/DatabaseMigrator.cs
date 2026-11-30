using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using JobManager.Infrastructure.Configuration;
using JobManager.Infrastructure.Files;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Options;

namespace JobManager.Infrastructure.Migrations;

internal sealed class DatabaseMigrator
{
    // Each entry upgrades the schema by one version. Append new entries, never
    // edit old ones.
    private static readonly string[] _shippedMigrations =
    [
        """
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
            application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
            status         TEXT NOT NULL,
            changed_at     TEXT NOT NULL
        );

        CREATE INDEX ix_status_history_application ON status_history(application_id);
        """,
        """
        CREATE TABLE settings (
            key        TEXT PRIMARY KEY,
            value      TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        """,
        """
        CREATE TABLE activities (
            id                INTEGER PRIMARY KEY AUTOINCREMENT,
            application_id    INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
            kind              TEXT NOT NULL,
            direction         TEXT,
            starts_at         TEXT NOT NULL,
            ends_at           TEXT,
            title             TEXT NOT NULL,
            participants      TEXT,
            location          TEXT,
            notes             TEXT,
            body              TEXT,
            done              INTEGER NOT NULL DEFAULT 0,
            email_from        TEXT,
            email_to          TEXT,
            email_cc          TEXT,
            email_message_id  TEXT,
            email_html        TEXT,
            email_attachments TEXT,
            created_at        TEXT NOT NULL,
            updated_at        TEXT NOT NULL
        );

        CREATE INDEX ix_activities_application ON activities(application_id, starts_at);
        CREATE INDEX ix_activities_starts_at ON activities(starts_at);

        CREATE TABLE activity_files (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            activity_id  INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
            file_name    TEXT NOT NULL,
            content_type TEXT NOT NULL,
            size         INTEGER NOT NULL,
            data         BLOB NOT NULL,
            created_at   TEXT NOT NULL
        );

        CREATE INDEX ix_activity_files_activity ON activity_files(activity_id);
        """,
        """
        ALTER TABLE applications ADD COLUMN stage TEXT;
        UPDATE applications SET status = 'inprogress' WHERE status IN ('applied', 'interview1', 'interview2');
        ALTER TABLE status_history RENAME COLUMN status TO value;
        ALTER TABLE status_history ADD COLUMN field TEXT NOT NULL DEFAULT 'status';
        """,
        """
        DELETE FROM settings WHERE key = 'ownEmailAddresses';
        """,
    ];

    internal static IReadOnlyList<string> ShippedMigrations => _shippedMigrations;

    internal IReadOnlyList<string> Migrations => _migrations;

    private readonly IOptions<StorageOptions> _storage;
    private readonly TimeProvider _timeProvider;
    private readonly IReadOnlyList<string> _migrations;

    public DatabaseMigrator(
        IOptions<StorageOptions> storage,
        TimeProvider timeProvider)
        : this(storage, timeProvider, _shippedMigrations)
    {
    }

    internal DatabaseMigrator(
        IOptions<StorageOptions> storage,
        TimeProvider timeProvider,
        IReadOnlyList<string> migrations)
    {
        _storage = storage;
        _timeProvider = timeProvider;
        _migrations = migrations;
    }

    public void Migrate(bool includeSampleApplication = false)
    {
        OwnerOnlyDirectory.Create(_storage.Value.DataDirectory);
        Migrate(new SqliteConnectionStringBuilder(
            _storage.Value.ConnectionString), includeSampleApplication);
    }

    // An imported file is updated before it replaces the database. Its backup
    // goes to the backups folder of the database.
    internal void MigrateImport(string filePath) =>
        Migrate(new SqliteConnectionStringBuilder
        {
            DataSource = filePath,
            Pooling = false,
        });

    [SuppressMessage(
        "Security",
        "S2077:Formatting SQL queries is security-sensitive",
        Justification =
            "SQLite does not accept a parameter in a PRAGMA statement. "
            + "The formatted value is the loop counter, an int, so no "
            + "outside text reaches it.")]
    private void Migrate(SqliteConnectionStringBuilder target, bool includeSampleApplication = false)
    {
        // With foreign keys on, a migration that rebuilds a table would delete
        // every row that refers to it. The check before each commit keeps the
        // references whole.
        target.ForeignKeys = false;
        using var connection = new SqliteConnection(target.ToString());
        connection.Open();
        long version = Scalar(connection, "PRAGMA user_version");
        if (version > _migrations.Count)
        {
            throw new InvalidOperationException(
                $"The database {target.DataSource} has schema version "
                + $"{version}, but this app only knows version "
                + $"{_migrations.Count}. "
                + "Install a newer version of Job Manager.");
        }

        if (version > 0 && version < _migrations.Count)
        {
            Backup(connection, version);
        }

        for (int i = (int)version; i < _migrations.Count; i++)
        {
            using SqliteTransaction transaction = connection.BeginTransaction();
            Execute(connection, transaction, _migrations[i]);
            if (i == 0 && includeSampleApplication)
            {
                AddSampleApplication(connection, transaction);
            }

            RefuseBrokenReferences(connection, transaction, i + 1);
            Execute(connection, transaction, $"PRAGMA user_version = {i + 1}");
            transaction.Commit();
        }
    }

    // The first schema transaction runs only once. A deletion stays deleted, even
    // when the sample was the last application in the database.
    private void AddSampleApplication(SqliteConnection connection, SqliteTransaction transaction)
    {
        using SqliteCommand command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = """
            INSERT INTO applications
                (company, title, description, notes, status, status_changed_at, created_at, updated_at)
            VALUES
                ('Example Workshop', 'Product Designer (sample)',
                 'Design accessible tools for a fictional workshop.',
                 'This is a sample application. You can edit it or delete it.',
                 'bookmarked', $now, $now, $now);
            INSERT INTO status_history (application_id, status, changed_at)
            VALUES (last_insert_rowid(), 'bookmarked', $now);
            """;
        command.Parameters.AddWithValue("$now", _timeProvider.GetUtcNow());
        command.ExecuteNonQuery();
    }

    private static void RefuseBrokenReferences(SqliteConnection connection, SqliteTransaction transaction, int version)
    {
        using SqliteCommand command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = "PRAGMA foreign_key_check";
        using SqliteDataReader reader = command.ExecuteReader();
        if (reader.Read())
        {
            throw new InvalidOperationException(
                $"Migration {version} leaves rows in {reader.GetString(0)} "
                + "that refer to missing rows. "
                + $"The database stays at version {version - 1}.");
        }
    }

    private static long Scalar(SqliteConnection connection, string sql)
    {
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = sql;
        return (long)(command.ExecuteScalar() ?? 0L);
    }

    private static void Execute(SqliteConnection connection, SqliteTransaction transaction, string sql)
    {
        using SqliteCommand command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = sql;
        command.ExecuteNonQuery();
    }

    private void Backup(SqliteConnection connection, long version)
    {
        string directory = Path.Combine(_storage.Value.DataDirectory, "backups");
        OwnerOnlyDirectory.Create(directory);
        string stamp = _timeProvider.GetLocalNow().ToString("yyyyMMdd-HHmmss", CultureInfo.InvariantCulture);
        string target = Path.Combine(directory, $"jobs-v{version}-{stamp}.db");
        var destinationOptions = new SqliteConnectionStringBuilder
        {
            DataSource = target,
            Pooling = false,
        };
        using var destination = new SqliteConnection(destinationOptions.ToString());
        connection.BackupDatabase(destination);
    }
}
