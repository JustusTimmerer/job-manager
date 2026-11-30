namespace JobManager.Domain.Activities;

public static class ActivityKinds
{
    public const string Email = "email";
    public const string Phone = "phone";
    public const string Video = "video";
    public const string Onsite = "onsite";
    public const string Note = "note";
    public const string Reminder = "reminder";

    public static readonly string[] All = [Email, Phone, Video, Onsite, Note, Reminder];

    public static readonly string[] Scheduled = [Phone, Video, Onsite, Reminder];

    public static readonly string[] Meetings = [Phone, Video, Onsite];

    public static bool IsKnown(string? kind) => All.Contains(kind);
}
