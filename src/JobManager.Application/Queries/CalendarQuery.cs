using JobManager.Application.Contracts;
using JobManager.Domain.Activities;
using JobManager.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Application.Queries;

public sealed class CalendarQuery(JobManagerDbContext context)
{
    public async Task<IReadOnlyList<AgendaItemResponse>> ExecuteAsync(
        DateTimeOffset from,
        DateTimeOffset to,
        CancellationToken cancellationToken) =>
        await context.Activities
            .AsNoTracking()
            .Where(activity => ActivityKinds.Scheduled.Contains(activity.Kind)
                && activity.StartsAt >= from
                && activity.StartsAt < to)
            .Join(
                context.Applications,
                activity => activity.ApplicationId,
                application => application.Id,
                AgendaItemResponse.Projection)
            .OrderBy(item => item.StartsAt)
            .ThenBy(item => item.Id)
            .ToListAsync(cancellationToken);
}
