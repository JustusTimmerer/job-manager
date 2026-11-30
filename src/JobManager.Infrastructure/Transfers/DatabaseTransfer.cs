using JobManager.Domain.Database;
using JobManager.Infrastructure.Configuration;
using JobManager.Infrastructure.Migrations;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Options;
using SQLitePCL;

namespace JobManager.Infrastructure.Transfers;

internal sealed class DatabaseTransfer : IDatabaseTransfer
{
    private static readonly TimeSpan _shippedBusyTimeout =
        TimeSpan.FromSeconds(30);

    private readonly IOptions<StorageOptions> _storage;
    private readonly DatabaseMigrator _migrator;
    private readonly string _temporaryFolder;
    private readonly TimeSpan _busyTimeout;

    public DatabaseTransfer(
        IOptions<StorageOptions> storage,
        DatabaseMigrator migrator)
        : this(storage, migrator, Path.GetTempPath(), _shippedBusyTimeout)
    {
    }

    internal DatabaseTransfer(
        IOptions<StorageOptions> storage,
        DatabaseMigrator migrator,
        string temporaryFolder,
        TimeSpan busyTimeout)
    {
        _storage = storage;
        _migrator = migrator;
        _temporaryFolder = temporaryFolder;
        _busyTimeout = busyTimeout;
    }

    public Task<Stream> ExportAsync(CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        string exportPath = TemporaryFile.Create(_temporaryFolder);
        bool handedOver = false;
        try
        {
            using (SqliteConnection database = OpenDatabase())
            using (SqliteConnection export = SqliteFile.Open(exportPath))
            {
                Copy(database, export, _busyTimeout);
            }

            Stream file = new FileStream(
                exportPath,
                FileMode.Open,
                FileAccess.Read,
                FileShare.None,
                bufferSize: 81920,
                FileOptions.DeleteOnClose | FileOptions.Asynchronous);
            handedOver = true;
            return Task.FromResult(file);
        }
        finally
        {
            if (!handedOver)
            {
                TemporaryFile.Delete(exportPath);
            }
        }
    }

    public async Task<IDatabaseImport> PrepareImportAsync(
        Stream file,
        CancellationToken cancellationToken)
    {
        string importPath = TemporaryFile.Create(_temporaryFolder);
        bool handedOver = false;
        try
        {
            await using (var upload = new FileStream(
                importPath,
                FileMode.Truncate,
                FileAccess.Write,
                FileShare.None,
                bufferSize: 81920,
                FileOptions.Asynchronous))
            {
                await file.CopyToAsync(upload, cancellationToken);
            }

            ImportCheck.Verify(importPath, _migrator.Migrations);
            _migrator.MigrateImport(importPath);
            using (SqliteConnection import = SqliteFile.Open(importPath))
            using (SqliteCommand command = import.CreateCommand())
            {
                // The copy takes the file header along, so a file in WAL mode
                // would switch the database to WAL mode.
                command.CommandText = "PRAGMA journal_mode = DELETE";
                await command.ExecuteNonQueryAsync(cancellationToken);
            }

            var prepared = new PreparedImport(
                importPath,
                _storage.Value.DatabasePath,
                _busyTimeout);
            handedOver = true;
            return prepared;
        }
        finally
        {
            if (!handedOver)
            {
                TemporaryFile.Delete(importPath);
            }
        }
    }

    // A copy waits for the requests that hold the database, as a request
    // waits for another one.
    internal static void Copy(
        SqliteConnection source,
        SqliteConnection target,
        TimeSpan busyTimeout)
    {
        WaitWhenBusy(source, busyTimeout);
        WaitWhenBusy(target, busyTimeout);
        source.BackupDatabase(target);
    }

    private SqliteConnection OpenDatabase() =>
        SqliteFile.Open(_storage.Value.DatabasePath);

    private static void WaitWhenBusy(
        SqliteConnection connection,
        TimeSpan busyTimeout)
    {
        int result = raw.sqlite3_busy_timeout(
            connection.Handle,
            (int)busyTimeout.TotalMilliseconds);
        SqliteException.ThrowExceptionForRC(result, connection.Handle);
    }
}
