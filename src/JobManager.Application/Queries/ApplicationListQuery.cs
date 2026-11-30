using JobManager.Application.Contracts;
using JobManager.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Application.Queries;

public sealed class ApplicationListQuery(JobManagerDbContext context)
{
    public async Task<IReadOnlyList<ApplicationResponse>> ExecuteAsync(
        CancellationToken cancellationToken) =>
        await context.Applications
            .AsNoTracking()
            .OrderByDescending(application => application.StatusChangedAt)
            .ThenByDescending(application => application.Id)
            .Select(ApplicationResponse.Projection)
            .ToListAsync(cancellationToken);
}
