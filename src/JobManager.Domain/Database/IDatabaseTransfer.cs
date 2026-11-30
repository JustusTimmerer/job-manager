namespace JobManager.Domain.Database;

// Export and import of the whole database while the app runs.
public interface IDatabaseTransfer
{
    // A complete and consistent copy, which is deleted when the stream closes.
    Task<Stream> ExportAsync(CancellationToken cancellationToken);

    // Takes the file and checks and updates it, without touching the
    // database. A file that cannot be imported throws
    // DatabaseFormatException.
    Task<IDatabaseImport> PrepareImportAsync(
        Stream file,
        CancellationToken cancellationToken);
}
