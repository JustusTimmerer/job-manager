using JobManager.Infrastructure.Configuration;
using JobManager.Infrastructure.Migrations;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Options;

namespace JobManager.Tests.Support;

// Database files of Job Manager that a test imports.
public static class DatabaseFiles
{
    public static string Create(
        string folder,
        int version,
        string rows = "",
        Func<string, string>? rewrite = null)
    {
        IOptions<StorageOptions> storage = Options.Create(new StorageOptions
        {
            DataDirectory = Path.Combine(folder, Guid.NewGuid().ToString("N")),
        });
        new DatabaseMigrator(
            storage,
            TimeProvider.System,
            [
                .. DatabaseMigrator.ShippedMigrations
                    .Take(version)
                    .Select(rewrite ?? (migration => migration)),
            ]).Migrate();
        SqlitePools.Clear(storage.Value.DatabasePath);
        if (rows.Length > 0)
        {
            Execute(storage.Value.DatabasePath, rows);
        }

        return storage.Value.DatabasePath;
    }

    public static void Execute(string filePath, string sql)
    {
        using SqliteConnection connection = Open(filePath);
        Execute(connection, sql);
    }

    public static void Execute(SqliteConnection connection, string sql)
    {
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = sql;
        command.ExecuteNonQuery();
    }

    public static object? Scalar(string filePath, string sql)
    {
        using SqliteConnection connection = Open(filePath);
        return Scalar(connection, sql);
    }

    public static object? Scalar(SqliteConnection connection, string sql)
    {
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = sql;
        return command.ExecuteScalar();
    }

    public static IReadOnlyList<string> Companies(string filePath)
    {
        using SqliteConnection connection = Open(filePath);
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = "SELECT company FROM applications ORDER BY id";
        using SqliteDataReader reader = command.ExecuteReader();
        var companies = new List<string>();
        while (reader.Read())
        {
            companies.Add(reader.GetString(0));
        }

        return companies;
    }

    // An application row at every shipped version.
    public static string Application(
        string company,
        string status = "applied") =>
        $"""
        INSERT INTO applications
            (company, title, status, status_changed_at, created_at, updated_at)
        VALUES (
            '{company}',
            'Senior .NET Developer',
            '{status}',
            '2026-10-01 09:00:00+00:00',
            '2026-10-01 09:00:00+00:00',
            '2026-10-01 09:00:00+00:00');
        """;

    public static SqliteConnection Open(string filePath)
    {
        var connection = new SqliteConnection(
            new SqliteConnectionStringBuilder
            {
                DataSource = filePath,
                ForeignKeys = false,
                Pooling = false,
            }.ToString());
        connection.Open();
        return connection;
    }
}
