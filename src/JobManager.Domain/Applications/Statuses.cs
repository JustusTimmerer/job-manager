namespace JobManager.Domain.Applications;

// Whether an application is still open. How far it got is the stage.
public static class Statuses
{
    public const string Bookmarked = "bookmarked";
    public const string InProgress = "inprogress";
    public const string Accepted = "accepted";
    // The user read the ad and decided not to apply.
    public const string NotApplied = "notapplied";
    public const string Rejected = "rejected";

    public static readonly string[] All = [Bookmarked, InProgress, Accepted, NotApplied, Rejected];

    public static bool IsKnown(string? status) => All.Contains(status);
}
