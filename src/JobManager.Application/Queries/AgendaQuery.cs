using JobManager.Application.Contracts;
using JobManager.Domain.Activities;
using JobManager.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Application.Queries;

// Open reminders of any date, and calls and interviews from the given moment
// on.
public sealed class AgendaQuery(JobManagerDbContext context)
{
    public async Task<IReadOnlyList<AgendaItemResponse>> ExecuteAsync(
        DateTimeOffset from,
        CancellationToken cancellationToken) =>
        await context.Activities
            .AsNoTracking()
            .Where(activity =>
                activity.Kind == ActivityKinds.Reminder && !activity.Done
                || ActivityKinds.Meetings.Contains(activity.Kind)
                    && activity.StartsAt >= from)
            .Join(
                context.Applications,
                activity => activity.ApplicationId,
                application => application.Id,
                AgendaItemResponse.Projection)
            .OrderBy(item => item.StartsAt)
            .ThenBy(item => item.Id)
            .ToListAsync(cancellationToken);
}
