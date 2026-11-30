using JobManager.Application.Contracts;
using JobManager.Domain.Activities;
using JobManager.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Application.Queries;

public sealed class ActivityQuery(JobManagerDbContext context)
{
    public async Task<ActivityResponse> ExecuteAsync(
        long id,
        CancellationToken cancellationToken) =>
        await context.Activities
            .AsNoTracking()
            .Where(activity => activity.Id == id)
            .Select(ActivityResponse.Projection)
            .SingleOrDefaultAsync(cancellationToken)
        ?? throw ActivityFailures.NotFound(id);
}
