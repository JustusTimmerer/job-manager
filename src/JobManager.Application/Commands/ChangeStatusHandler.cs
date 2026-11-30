using JobManager.Domain.Applications;

namespace JobManager.Application.Commands;

public sealed class ChangeStatusHandler(IJobApplicationRepository applications, TimeProvider timeProvider)
{
    public async Task<JobApplication> HandleAsync(long id, string status, CancellationToken cancellationToken)
    {
        JobApplication application =
            await applications.FindAsync(id, cancellationToken)
            ?? throw JobApplicationFailures.NotFound(id);
        application.ChangeStatus(status, timeProvider.GetLocalNow());
        await applications.SaveChangesAsync(cancellationToken);
        return application;
    }
}
