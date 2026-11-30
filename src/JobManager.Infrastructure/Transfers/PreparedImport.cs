using JobManager.Domain.Database;
using Microsoft.Data.Sqlite;

namespace JobManager.Infrastructure.Transfers;

// SQLite copies a database page by page in one transaction of the target. So
// the import writes into the open database file instead of replacing it: the
// connections in the pool stay valid and read the new rows, and a copy that
// fails halfway is rolled back.
internal sealed class PreparedImport(
    string importPath,
    string databasePath,
    TimeSpan busyTimeout)
    : IDatabaseImport
{
    public void ReplaceDatabase()
    {
        using SqliteConnection import = SqliteFile.Open(importPath);
        using SqliteConnection database = SqliteFile.Open(databasePath);
        DatabaseTransfer.Copy(import, database, busyTimeout);
    }

    public void Dispose() => TemporaryFile.Delete(importPath);
}
