using JobManager.Domain.Activities;

namespace JobManager.Application.Commands;

public sealed class DeleteActivityHandler(IActivityRepository activities)
{
    public async Task HandleAsync(long id, CancellationToken cancellationToken)
    {
        Activity activity = await activities.FindAsync(id, cancellationToken) ?? throw ActivityFailures.NotFound(id);
        activities.Remove(activity);
        await activities.SaveChangesAsync(cancellationToken);
    }
}
