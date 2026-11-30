using JobManager.Domain.Activities;

namespace JobManager.Application.Contracts;

public sealed record AttachedMailResponse
{
    public required long ApplicationId { get; init; }

    public required ActivityResponse Activity { get; init; }

    public static AttachedMailResponse From(Activity activity) => new()
    {
        ApplicationId = activity.ApplicationId,
        Activity = ActivityResponse.From(activity),
    };
}
