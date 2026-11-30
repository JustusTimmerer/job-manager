using JobManager.Infrastructure.Migrations;
using JobManager.Infrastructure.Transfers;
using JobManager.Tests.Support;
using Microsoft.Data.Sqlite;

namespace JobManager.Tests.Unit.Infrastructure.Transfers;

public sealed class DatabaseTransferTests : IDisposable
{
    private const int SqliteFull = 13;

    private readonly string _files = Path.Combine(
        Path.GetTempPath(),
        "jobmanager-tests",
        Guid.NewGuid().ToString("N"));

    public void Dispose()
    {
        if (Directory.Exists(_files))
        {
            Directory.Delete(_files, recursive: true);
        }
    }

    [Fact]
    public void Copy_TargetRunsOutOfSpaceHalfway_KeepsTheTargetAsItWas()
    {
        int version = DatabaseMigrator.ShippedMigrations.Count;
        string source = DatabaseFiles.Create(
            _files,
            version,
            string.Concat(Enumerable.Range(1, 500).Select(number =>
                DatabaseFiles.Application($"Company {number}"))));
        string target = DatabaseFiles.Create(
            _files,
            version,
            DatabaseFiles.Application("Contoso GmbH"));
        using SqliteConnection sourceConnection = DatabaseFiles.Open(source);
        using SqliteConnection targetConnection = DatabaseFiles.Open(target);
        long targetPages = (long)DatabaseFiles.Scalar(
            targetConnection,
            "PRAGMA page_count")!;
        DatabaseFiles.Execute(
            targetConnection,
            $"PRAGMA max_page_count = {targetPages + 2}");
        using SqliteConnection reader = DatabaseFiles.Open(target);
        Assert.Equal(
            1L,
            DatabaseFiles.Scalar(reader, "SELECT count(*) FROM applications"));

        SqliteException error = Assert.Throws<SqliteException>(() =>
            DatabaseTransfer.Copy(
                sourceConnection,
                targetConnection,
                TimeSpan.FromSeconds(30)));

        Assert.Equal(SqliteFull, error.SqliteErrorCode);
        Assert.Equal("ok", DatabaseFiles.Scalar(reader, "PRAGMA integrity_check"));
        Assert.Equal(
            1L,
            DatabaseFiles.Scalar(reader, "SELECT count(*) FROM applications"));
        Assert.Equal(["Contoso GmbH"], DatabaseFiles.Companies(target));
    }
}
