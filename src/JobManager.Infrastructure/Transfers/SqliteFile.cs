using Microsoft.Data.Sqlite;

namespace JobManager.Infrastructure.Transfers;

internal static class SqliteFile
{
    // Without the pool, no connection stays open after its use, so the file
    // can be deleted on every system.
    public static SqliteConnection Open(string filePath)
    {
        var connection = new SqliteConnection(
            new SqliteConnectionStringBuilder
            {
                DataSource = filePath,
                Mode = SqliteOpenMode.ReadWrite,
                Pooling = false,
            }.ToString());
        connection.Open();
        return connection;
    }
}
