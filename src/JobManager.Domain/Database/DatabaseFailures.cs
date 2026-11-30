using JobManager.Domain.SeedWork;

namespace JobManager.Domain.Database;

public static class DatabaseFailures
{
    private const string Unchanged = " The current database stays as it is.";

    public static DatabaseFormatException NotADatabase() =>
        new("The file is not a SQLite database." + Unchanged);

    public static DatabaseFormatException Damaged(Exception? cause = null) =>
        new(
            "The file is a damaged database. It fails the integrity check "
                + "of SQLite."
                + Unchanged,
            cause);

    public static DatabaseFormatException OtherSchema() =>
        new(
            "The file is a SQLite database, but not one of Job Manager."
                + Unchanged);

    public static DatabaseFormatException BrokenReferences() =>
        new(
            "The file has entries that refer to entries that are missing."
                + Unchanged);

    public static StaleDatabaseException Replaced() =>
        new(
            "The database was replaced after this page read it. Load the "
                + "page again to see the current data.");

    public static DatabaseBusyException Busy() =>
        new(
            "Other requests kept the database busy, so the import did not "
                + "start. Try it again."
                + Unchanged);

    public static DatabaseFormatException NewerVersion(
        long version,
        int knownVersion) =>
        new(
            $"The file has schema version {version}, but this version of "
                + $"Job Manager knows only versions up to {knownVersion}. "
                + "Install a newer version of Job Manager to import it."
                + Unchanged);
}
