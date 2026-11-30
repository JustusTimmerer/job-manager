using JobManager.Domain.Applications;

namespace JobManager.Application.Commands;

public sealed class DeleteApplicationHandler(IJobApplicationRepository applications)
{
    public async Task HandleAsync(long id, CancellationToken cancellationToken)
    {
        JobApplication application =
            await applications.FindAsync(id, cancellationToken)
            ?? throw JobApplicationFailures.NotFound(id);
        applications.Remove(application);
        await applications.SaveChangesAsync(cancellationToken);
    }
}
