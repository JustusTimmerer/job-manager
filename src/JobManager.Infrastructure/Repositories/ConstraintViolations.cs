using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Infrastructure.Repositories;

// A check that the store has or lacks a row races with a second caller. The
// constraint of the store is the backstop, and each repository answers its
// violation as the check would have.
internal static class ConstraintViolations
{
    private const int PrimaryKeyViolation = 1555;
    private const int ForeignKeyViolation = 787;

    public static bool IsPrimaryKey(DbUpdateException exception) => Code(exception) == PrimaryKeyViolation;

    public static bool IsForeignKey(DbUpdateException exception) => Code(exception) == ForeignKeyViolation;

    private static int? Code(DbUpdateException exception) =>
        (exception.InnerException as SqliteException)?.SqliteExtendedErrorCode;
}
