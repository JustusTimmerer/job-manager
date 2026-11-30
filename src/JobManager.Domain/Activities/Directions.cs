namespace JobManager.Domain.Activities;

public static class Directions
{
    public const string Incoming = "incoming";
    public const string Outgoing = "outgoing";

    public static readonly string[] All = [Incoming, Outgoing];

    public static bool IsKnown(string? direction) => All.Contains(direction);
}
