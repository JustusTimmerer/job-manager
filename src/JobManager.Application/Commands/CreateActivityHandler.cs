using JobManager.Domain.Activities;
using JobManager.Domain.Applications;

namespace JobManager.Application.Commands;

public sealed class CreateActivityHandler(
    IActivityRepository activities,
    IJobApplicationRepository applications,
    TimeProvider timeProvider)
{
    public async Task<Activity> HandleAsync(
        long applicationId,
        ActivityDetails details,
        bool done,
        CancellationToken cancellationToken)
    {
        if (!await applications.ExistsAsync(applicationId, cancellationToken))
        {
            throw JobApplicationFailures.NotFound(applicationId);
        }

        var activity = new Activity(applicationId, details, done, timeProvider.GetLocalNow());
        activities.Add(activity);
        await activities.SaveChangesAsync(cancellationToken);
        return activity;
    }
}
