using JobManager.Domain.SeedWork;

namespace JobManager.Domain.UserBoundary;

public static class UserBoundaryFailures
{
    public static OtherUserException OtherUser() =>
        new(OperatingSystem.IsWindows()
            ? "Job Manager runs for another Windows user on this computer."
            : "Job Manager runs for another user on this computer.");

    // The window of Job Manager sends its origin and its key with every
    // export and import.
    public static ForeignCallerException NotTheUI() =>
        new("Only the window of Job Manager can export or import the "
            + "database.");
}
