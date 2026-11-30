using System.Linq.Expressions;
using JobManager.Domain.Activities;

namespace JobManager.Application.Contracts;

public sealed record ActivityResponse
{
    private static readonly Func<Activity, ActivityResponse> _from = Projection.Compile();

    public static Expression<Func<Activity, ActivityResponse>> Projection =>
        activity => new ActivityResponse
        {
            Id = activity.Id,
            ApplicationId = activity.ApplicationId,
            Kind = activity.Kind,
            Direction = activity.Direction,
            StartsAt = activity.StartsAt,
            EndsAt = activity.EndsAt,
            Title = activity.Title,
            Participants = activity.Participants,
            Location = activity.Location,
            Notes = activity.Notes,
            Body = activity.Body,
            Done = activity.Done,
            EmailFrom = activity.EmailFrom,
            EmailTo = activity.EmailTo,
            EmailCc = activity.EmailCc,
            EmailAttachments = activity.EmailAttachments,
            HasHtml = activity.EmailHtml != null,
            CreatedAt = activity.CreatedAt,
            UpdatedAt = activity.UpdatedAt,
            Files = activity.Files
                .OrderBy(file => file.Id)
                .Select(file => new ActivityFileResponse
                {
                    Id = file.Id,
                    ActivityId = file.ActivityId,
                    FileName = file.FileName,
                    ContentType = file.ContentType,
                    Size = file.Size,
                })
                .ToList(),
        };

    public required long Id { get; init; }

    public required long ApplicationId { get; init; }

    public required string Kind { get; init; }

    public required string? Direction { get; init; }

    public required DateTimeOffset StartsAt { get; init; }

    public required DateTimeOffset? EndsAt { get; init; }

    public required string Title { get; init; }

    public required string? Participants { get; init; }

    public required string? Location { get; init; }

    public required string? Notes { get; init; }

    public required string? Body { get; init; }

    public required bool Done { get; init; }

    public required string? EmailFrom { get; init; }

    public required string? EmailTo { get; init; }

    public required string? EmailCc { get; init; }

    public required string? EmailAttachments { get; init; }

    public required bool HasHtml { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public required DateTimeOffset UpdatedAt { get; init; }

    public required IReadOnlyList<ActivityFileResponse> Files { get; init; }

    public static ActivityResponse From(Activity activity) => _from(activity);
}
