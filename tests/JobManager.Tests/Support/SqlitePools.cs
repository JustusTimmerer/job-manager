using Microsoft.Data.Sqlite;

namespace JobManager.Tests.Support;

// SqliteConnection.ClearAllPools also closes the idle connections of tests that
// still run, and a request that takes one of them fails.
public static class SqlitePools
{
    public static void Clear(string databasePath)
    {
        foreach (bool foreignKeys in (bool[])[true, false])
        {
            var options = new SqliteConnectionStringBuilder
            {
                DataSource = databasePath,
                ForeignKeys = foreignKeys,
            };
            using var connection = new SqliteConnection(options.ToString());
            SqliteConnection.ClearPool(connection);
        }
    }
}
