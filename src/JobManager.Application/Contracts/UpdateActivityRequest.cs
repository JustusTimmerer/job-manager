using JobManager.Domain.Activities;

namespace JobManager.Application.Contracts;

public sealed record UpdateActivityRequest
{
    public long? ApplicationId { get; init; }

    public required string Kind { get; init => field = value.Trim(); }

    public string? Direction { get; init => field = RequestText.Clean(value); }

    public required DateTimeOffset StartsAt { get; init => field = value.ToUniversalTime(); }

    public DateTimeOffset? EndsAt { get; init => field = value?.ToUniversalTime(); }

    public required string Title { get; init => field = value.Trim(); }

    public string? Participants { get; init => field = RequestText.Clean(value); }

    public string? Location { get; init => field = RequestText.Clean(value); }

    public string? Notes { get; init => field = RequestText.Clean(value); }

    public bool? Done { get; init; }

    public ActivityDetails ToDetails() => new()
    {
        Kind = Kind,
        Direction = Direction,
        StartsAt = StartsAt,
        EndsAt = EndsAt,
        Title = Title,
        Participants = Participants,
        Location = Location,
        Notes = Notes,
    };
}
