using JobManager.Domain.Desktop;

namespace JobManager.Infrastructure.Extension;

internal sealed class ExtensionCopy(string? copyDirectory) : IExtensionCopy
{
    public string? CopyDirectory => copyDirectory;

    // .NET reads XDG_DOCUMENTS_DIR and user-dirs.dirs as xdg-user-dir does, and
    // falls back to ~/Documents.
    public static string? DefaultDirectory() =>
        OperatingSystem.IsLinux()
            ? InDocuments(Environment.GetFolderPath(
                Environment.SpecialFolder.MyDocuments,
                Environment.SpecialFolderOption.DoNotVerify))
            : null;

    // Without a home folder the system names no Documents folder, and a
    // relative path would land in the working directory.
    internal static string? InDocuments(string documents) =>
        Path.IsPathFullyQualified(documents)
            ? Path.Combine(documents, "Job Manager", "extension")
            : null;

    public bool IsCurrent(string sourceDirectory)
    {
        if (copyDirectory is null || !Directory.Exists(copyDirectory))
        {
            return false;
        }

        string[] files = RelativeFiles(sourceDirectory);
        return files.SequenceEqual(
                RelativeFiles(copyDirectory),
                StringComparer.Ordinal)
            && files.All(file => SameContent(
                Path.Combine(sourceDirectory, file),
                Path.Combine(copyDirectory, file)));
    }

    public void Replace(string sourceDirectory)
    {
        string target = copyDirectory ?? throw new InvalidOperationException(
            "This system loads the extension from the program folder.");
        if (Directory.Exists(target))
        {
            Directory.Delete(target, recursive: true);
        }

        foreach (string file in RelativeFiles(sourceDirectory))
        {
            Directory.CreateDirectory(Path.Combine(
                target,
                Path.GetDirectoryName(file) ?? string.Empty));
            File.Copy(
                Path.Combine(sourceDirectory, file),
                Path.Combine(target, file));
        }
    }

    private static string[] RelativeFiles(string directory) =>
        [
            .. Directory
                .EnumerateFiles(directory, "*", SearchOption.AllDirectories)
                .Select(file => Path.GetRelativePath(directory, file))
                .Order(StringComparer.Ordinal),
        ];

    private static bool SameContent(string source, string copy) =>
        File.ReadAllBytes(source).AsSpan().SequenceEqual(File.ReadAllBytes(copy));
}
