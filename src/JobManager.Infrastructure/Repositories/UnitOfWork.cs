using JobManager.Domain.SeedWork;
using Microsoft.EntityFrameworkCore.Storage;

namespace JobManager.Infrastructure.Repositories;

// The repositories of one request share the context, so their saves join its
// transaction.
internal sealed class UnitOfWork(JobManagerDbContext context) : IUnitOfWork
{
    public async Task<TResult> ExecuteAsync<TResult>(Func<Task<TResult>> work, CancellationToken cancellationToken)
    {
        await using IDbContextTransaction transaction = await context.Database.BeginTransactionAsync(cancellationToken);
        TResult result = await work();
        await transaction.CommitAsync(cancellationToken);
        return result;
    }
}
