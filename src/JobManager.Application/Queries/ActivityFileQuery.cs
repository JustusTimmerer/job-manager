using JobManager.Application.Contracts;
using JobManager.Domain.Activities;
using JobManager.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Application.Queries;

public sealed class ActivityFileQuery(JobManagerDbContext context)
{
    public async Task<StoredFile> ExecuteAsync(
        long id,
        CancellationToken cancellationToken) =>
        await context.ActivityFiles
            .AsNoTracking()
            .Where(file => file.Id == id)
            .Join(
                context.ActivityFileContents,
                file => file.Id,
                content => content.Id,
                (file, content) => new StoredFile
                {
                    FileName = file.FileName,
                    ContentType = file.ContentType,
                    Data = content.Data,
                })
            .SingleOrDefaultAsync(cancellationToken)
        ?? throw ActivityFailures.FileNotFound(id);
}
