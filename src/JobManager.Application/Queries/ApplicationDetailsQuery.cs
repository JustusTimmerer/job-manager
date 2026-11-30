using JobManager.Application.Contracts;
using JobManager.Domain.Applications;
using JobManager.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Application.Queries;

public sealed class ApplicationDetailsQuery(JobManagerDbContext context)
{
    public async Task<ApplicationDetailsResponse> ExecuteAsync(long id, CancellationToken cancellationToken)
    {
        ApplicationResponse application = await context.Applications
            .AsNoTracking()
            .Where(candidate => candidate.Id == id)
            .Select(ApplicationResponse.Projection)
            .SingleOrDefaultAsync(cancellationToken)
            ?? throw JobApplicationFailures.NotFound(id);
        List<HistoryEntryResponse> history = await context.Applications
            .AsNoTracking()
            .Where(candidate => candidate.Id == id)
            .SelectMany(candidate => candidate.History)
            .OrderBy(entry => entry.ChangedAt)
            .ThenBy(entry => entry.Id)
            .Select(HistoryEntryResponse.Projection)
            .ToListAsync(cancellationToken);
        return new ApplicationDetailsResponse { Application = application, History = history };
    }
}
