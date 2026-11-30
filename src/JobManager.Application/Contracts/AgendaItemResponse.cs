using System.Linq.Expressions;
using JobManager.Domain.Activities;
using JobManager.Domain.Applications;

namespace JobManager.Application.Contracts;

public sealed record AgendaItemResponse
{
    public static Expression<Func<Activity, JobApplication, AgendaItemResponse>>
        Projection =>
        (activity, application) => new AgendaItemResponse
        {
            Id = activity.Id,
            ApplicationId = activity.ApplicationId,
            Company = application.Company,
            ApplicationTitle = application.Title,
            ApplicationStatus = application.Status,
            Kind = activity.Kind,
            Title = activity.Title,
            StartsAt = activity.StartsAt,
            EndsAt = activity.EndsAt,
            Location = activity.Location,
            Done = activity.Done,
        };

    public required long Id { get; init; }

    public required long ApplicationId { get; init; }

    public required string Company { get; init; }

    public required string ApplicationTitle { get; init; }

    public required string ApplicationStatus { get; init; }

    public required string Kind { get; init; }

    public required string Title { get; init; }

    public required DateTimeOffset StartsAt { get; init; }

    public required DateTimeOffset? EndsAt { get; init; }

    public required string? Location { get; init; }

    public required bool Done { get; init; }
}
