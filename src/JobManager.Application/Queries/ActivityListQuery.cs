using JobManager.Application.Contracts;
using JobManager.Domain.Applications;
using JobManager.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Application.Queries;

public sealed class ActivityListQuery(JobManagerDbContext context)
{
    public async Task<IReadOnlyList<ActivityResponse>> ExecuteAsync(
        long applicationId,
        CancellationToken cancellationToken)
    {
        if (!await context.Applications.AnyAsync(application => application.Id == applicationId, cancellationToken))
        {
            throw JobApplicationFailures.NotFound(applicationId);
        }

        return await context.Activities
            .AsNoTracking()
            .Where(activity => activity.ApplicationId == applicationId)
            .OrderByDescending(activity => activity.StartsAt)
            .ThenByDescending(activity => activity.Id)
            .Select(ActivityResponse.Projection)
            .ToListAsync(cancellationToken);
    }
}
