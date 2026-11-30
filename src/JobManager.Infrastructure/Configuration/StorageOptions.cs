using Microsoft.Data.Sqlite;

namespace JobManager.Infrastructure.Configuration;

public sealed class StorageOptions
{
    // Without DoNotVerify, a missing ~/.local/share gives an empty path, and
    // the data lands in the working directory.
    public string DataDirectory { get; set; } = Path.Combine(
        Environment.GetFolderPath(
            Environment.SpecialFolder.LocalApplicationData,
            Environment.SpecialFolderOption.DoNotVerify),
        "JobManager");

    public string DatabasePath => Path.Combine(DataDirectory, "jobs.db");

    internal string ConnectionString => new SqliteConnectionStringBuilder
    {
        DataSource = DatabasePath,
        ForeignKeys = true,
    }.ToString();
}
