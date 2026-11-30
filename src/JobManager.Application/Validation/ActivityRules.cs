using JobManager.Domain.Activities;

namespace JobManager.Application.Validation;

internal static class ActivityRules
{
    public static Dictionary<string, string[]> Validate(
        string kind,
        string? direction,
        DateTimeOffset startsAt,
        DateTimeOffset? endsAt,
        string title)
    {
        var errors = new Dictionary<string, string[]>();
        if (!ActivityKinds.IsKnown(kind))
        {
            errors["kind"] = [$"Kind must be one of: {string.Join(", ", ActivityKinds.All)}."];
        }

        if (direction is not null && !Directions.IsKnown(direction))
        {
            errors["direction"] = ["Direction must be incoming or outgoing."];
        }

        if (endsAt < startsAt)
        {
            errors["endsAt"] = ["The end must be after the start."];
        }

        if (title.Length == 0)
        {
            errors["title"] = ["A title is required."];
        }

        return errors;
    }
}
