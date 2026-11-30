using JobManager.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Application.Queries;

public sealed class ApplicationsWithMailQuery(JobManagerDbContext context)
{
    public async Task<IReadOnlyList<long>> ExecuteAsync(
        string messageId,
        CancellationToken cancellationToken) =>
        await context.Activities
            .AsNoTracking()
            .Where(activity => activity.EmailMessageId == messageId)
            .Select(activity => activity.ApplicationId)
            .Distinct()
            .OrderBy(applicationId => applicationId)
            .ToListAsync(cancellationToken);
}
