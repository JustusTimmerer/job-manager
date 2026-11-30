using JobManager.Domain.Mail;
using JobManager.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Application.Queries;

// The matcher keeps this order for suggestions with the same score.
public sealed class MailCandidatesQuery(JobManagerDbContext context)
{
    public async Task<IReadOnlyList<MailCandidate>> ExecuteAsync(
        CancellationToken cancellationToken) =>
        await context.Applications
            .AsNoTracking()
            .OrderByDescending(application => application.StatusChangedAt)
            .ThenByDescending(application => application.Id)
            .Select(
                application => new MailCandidate(
                    application.Id,
                    application.Company,
                    application.Url))
            .ToListAsync(cancellationToken);
}
