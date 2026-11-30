namespace JobManager.Infrastructure.Files;

// The data folder holds the mails, so on Linux no other user may enter it.
// Windows keeps the folder of each user private already.
internal static class OwnerOnlyDirectory
{
    private const UnixFileMode OwnerOnly =
        UnixFileMode.UserRead
        | UnixFileMode.UserWrite
        | UnixFileMode.UserExecute;

    // The mode of CreateDirectory reaches only the last folder of the path, so
    // each missing folder above it is created here first. A folder that exists
    // already keeps its mode.
    public static void Create(string directory)
    {
        if (OperatingSystem.IsWindows())
        {
            Directory.CreateDirectory(directory);
        }
        else
        {
            string? parent = Path.GetDirectoryName(
                Path.TrimEndingDirectorySeparator(Path.GetFullPath(directory)));
            if (parent is not null && !Directory.Exists(parent))
            {
                Create(parent);
            }

            Directory.CreateDirectory(directory, OwnerOnly);
        }
    }
}
