namespace JobManager.Infrastructure.Transfers;

// A copy of the database holds the mails, so on Linux no other user may read
// it. Windows keeps the temporary folder of each user private already.
internal static class TemporaryFile
{
    private static readonly string[] _sqliteSuffixes =
        [string.Empty, "-journal", "-wal", "-shm"];

    public static string Create(string folder)
    {
        string filePath = Path.Combine(
            folder,
            $"jobmanager-{Guid.NewGuid():N}.db");
        var options = new FileStreamOptions
        {
            Mode = FileMode.CreateNew,
            Access = FileAccess.Write,
        };
        if (!OperatingSystem.IsWindows())
        {
            options.UnixCreateMode =
                UnixFileMode.UserRead | UnixFileMode.UserWrite;
        }

        new FileStream(filePath, options).Dispose();
        return filePath;
    }

    // SQLite keeps its journal in files next to the database.
    public static void Delete(string filePath)
    {
        foreach (string suffix in _sqliteSuffixes)
        {
            File.Delete(filePath + suffix);
        }
    }
}
