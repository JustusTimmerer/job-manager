using JobManager.Domain.Applications;

namespace JobManager.Application.Commands;

public sealed class ChangeStageHandler(IJobApplicationRepository applications, TimeProvider timeProvider)
{
    public async Task<JobApplication> HandleAsync(long id, string? stage, CancellationToken cancellationToken)
    {
        JobApplication application =
            await applications.FindAsync(id, cancellationToken)
            ?? throw JobApplicationFailures.NotFound(id);
        application.ChangeStage(stage, timeProvider.GetLocalNow());
        await applications.SaveChangesAsync(cancellationToken);
        return application;
    }
}
