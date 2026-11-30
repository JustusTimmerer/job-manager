namespace JobManager.Domain.Activities;

public sealed record ActivityDetails
{
    public required string Kind
    {
        get;
        init
        {
            if (!ActivityKinds.IsKnown(value))
            {
                throw new ArgumentException($"The activity kind '{value}' is not known.", nameof(value));
            }

            field = value;
        }
    }

    public string? Direction
    {
        get;
        init
        {
            if (value is not null && !Directions.IsKnown(value))
            {
                throw new ArgumentException($"The direction '{value}' is not known.", nameof(value));
            }

            field = value;
        }
    }

    public required DateTimeOffset StartsAt { get; init; }

    public DateTimeOffset? EndsAt { get; init; }

    public required string Title
    {
        get;
        init
        {
            ArgumentException.ThrowIfNullOrWhiteSpace(value);
            field = value;
        }
    }

    public string? Participants { get; init; }

    public string? Location { get; init; }

    public string? Notes { get; init; }
}
