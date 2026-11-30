using JobManager.Domain.Activities;
using JobManager.Domain.Applications;

namespace JobManager.Application.Commands;

public sealed class UpdateActivityHandler(
    IActivityRepository activities,
    IJobApplicationRepository applications,
    TimeProvider timeProvider)
{
    public async Task<Activity> HandleAsync(
        long id,
        long? applicationId,
        ActivityDetails details,
        bool? done,
        CancellationToken cancellationToken)
    {
        if (applicationId is { } target && !await applications.ExistsAsync(target, cancellationToken))
        {
            throw JobApplicationFailures.NotFound(target);
        }

        Activity activity = await activities.FindAsync(id, cancellationToken) ?? throw ActivityFailures.NotFound(id);
        DateTimeOffset localNow = timeProvider.GetLocalNow();
        if (applicationId is { } moveTo)
        {
            activity.MoveTo(moveTo, localNow);
        }

        activity.Edit(details, localNow);
        if (done is { } isDone)
        {
            activity.SetDone(isDone, localNow);
        }

        await activities.SaveChangesAsync(cancellationToken);
        return activity;
    }
}
