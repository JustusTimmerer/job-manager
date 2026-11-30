using System.Text.RegularExpressions;
using JobManager.Domain.Database;
using Microsoft.Data.Sqlite;

namespace JobManager.Infrastructure.Transfers;

// Job Manager imports only a file that it can update and use as its database.
internal static partial class ImportCheck
{
    private const int SqliteCorrupt = 11;
    private const int SqliteNotADatabase = 26;

    // Every object with the statement that defines it, so a changed
    // constraint counts as well as a changed column. SQLite keeps the
    // statements as the migrations wrote them, and a line break in a
    // migration depends on how the source was checked out.
    private const string SchemaQuery = """
        SELECT type, name, tbl_name, sql
        FROM sqlite_schema
        WHERE name NOT LIKE 'sqlite\_%' ESCAPE '\'
        ORDER BY type, name
        """;

    public static void Verify(string filePath, IReadOnlyList<string> migrations)
    {
        if (!StartsWithSqliteHeader(filePath))
        {
            throw DatabaseFailures.NotADatabase();
        }

        // SQLite reports a file that it cannot read at all with an exception,
        // and the integrity check reports the damage that it can read.
        try
        {
            using SqliteConnection connection = SqliteFile.Open(filePath);
            if (Text(connection, "PRAGMA integrity_check") != "ok")
            {
                throw DatabaseFailures.Damaged();
            }

            long version =
                (long)(Value(connection, "PRAGMA user_version") ?? 0L);
            if (version > migrations.Count)
            {
                throw DatabaseFailures.NewerVersion(version, migrations.Count);
            }

            if (version <= 0
                || !Schema(connection).SequenceEqual(
                    ReferenceSchema(migrations, (int)version),
                    StringComparer.Ordinal))
            {
                throw DatabaseFailures.OtherSchema();
            }

            if (Value(connection, "PRAGMA foreign_key_check") is not null)
            {
                throw DatabaseFailures.BrokenReferences();
            }
        }
        catch (SqliteException exception) when (
            exception.SqliteErrorCode is SqliteCorrupt or SqliteNotADatabase)
        {
            throw DatabaseFailures.Damaged(exception);
        }
    }

    private static bool StartsWithSqliteHeader(string filePath)
    {
        ReadOnlySpan<byte> header = "SQLite format 3\0"u8;
        Span<byte> start = stackalloc byte[header.Length];
        using FileStream file = File.OpenRead(filePath);
        int read = file.ReadAtLeast(
            start,
            start.Length,
            throwOnEndOfStream: false);
        return read == start.Length && start.SequenceEqual(header);
    }

    // The tables that the migrations up to the version build.
    private static List<string> ReferenceSchema(
        IReadOnlyList<string> migrations,
        int version)
    {
        using var reference = new SqliteConnection(
            new SqliteConnectionStringBuilder
            {
                DataSource = ":memory:",
                Pooling = false,
            }.ToString());
        reference.Open();
        foreach (string migration in migrations.Take(version))
        {
            using SqliteCommand command = reference.CreateCommand();
            command.CommandText = migration;
            command.ExecuteNonQuery();
        }

        return Schema(reference);
    }

    private static List<string> Schema(SqliteConnection connection)
    {
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = SchemaQuery;
        using SqliteDataReader reader = command.ExecuteReader();
        var schema = new List<string>();
        while (reader.Read())
        {
            string statement =
                reader.IsDBNull(3) ? string.Empty : reader.GetString(3);
            schema.Add(string.Join(
                ' ',
                reader.GetString(0),
                reader.GetString(1),
                reader.GetString(2),
                Whitespace().Replace(statement, " ")));
        }

        return schema;
    }

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();

    private static string? Text(SqliteConnection connection, string sql) =>
        Value(connection, sql) as string;

    private static object? Value(SqliteConnection connection, string sql)
    {
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = sql;
        return command.ExecuteScalar();
    }
}
