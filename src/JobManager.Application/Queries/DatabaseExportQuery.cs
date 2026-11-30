using JobManager.Domain.Database;

namespace JobManager.Application.Queries;

public sealed class DatabaseExportQuery(IDatabaseTransfer transfer)
{
    public Task<Stream> ExecuteAsync(CancellationToken cancellationToken) =>
        transfer.ExportAsync(cancellationToken);
}
