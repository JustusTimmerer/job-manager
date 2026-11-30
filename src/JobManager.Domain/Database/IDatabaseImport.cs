namespace JobManager.Domain.Database;

// A checked file that waits to replace the database. Disposing it deletes the
// file.
public interface IDatabaseImport : IDisposable
{
    // The caller makes sure that no other request uses the database meanwhile.
    void ReplaceDatabase();
}
