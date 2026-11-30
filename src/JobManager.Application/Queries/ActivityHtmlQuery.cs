using JobManager.Application.Contracts;
using JobManager.Domain.Activities;
using JobManager.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Application.Queries;

public sealed class ActivityHtmlQuery(JobManagerDbContext context)
{
    public async Task<ActivityHtmlResponse> ExecuteAsync(
        long id,
        CancellationToken cancellationToken) =>
        await context.Activities
            .AsNoTracking()
            .Where(activity => activity.Id == id)
            .Select(ActivityHtmlResponse.Projection)
            .SingleOrDefaultAsync(cancellationToken)
        ?? throw ActivityFailures.NotFound(id);
}
