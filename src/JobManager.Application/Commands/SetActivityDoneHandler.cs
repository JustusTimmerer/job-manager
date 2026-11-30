using JobManager.Domain.Activities;

namespace JobManager.Application.Commands;

public sealed class SetActivityDoneHandler(IActivityRepository activities, TimeProvider timeProvider)
{
    public async Task<Activity> HandleAsync(long id, bool done, CancellationToken cancellationToken)
    {
        Activity activity = await activities.FindAsync(id, cancellationToken) ?? throw ActivityFailures.NotFound(id);
        activity.SetDone(done, timeProvider.GetLocalNow());
        await activities.SaveChangesAsync(cancellationToken);
        return activity;
    }
}
