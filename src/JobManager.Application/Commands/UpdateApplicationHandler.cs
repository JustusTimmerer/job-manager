using JobManager.Domain.Applications;

namespace JobManager.Application.Commands;

public sealed class UpdateApplicationHandler(IJobApplicationRepository applications, TimeProvider timeProvider)
{
    public async Task<JobApplication> HandleAsync(
        long id,
        JobAd ad,
        string? notes,
        string status,
        string? stage,
        DateOnly? appliedOn,
        CancellationToken cancellationToken)
    {
        JobApplication application =
            await applications.FindAsync(id, cancellationToken)
            ?? throw JobApplicationFailures.NotFound(id);
        application.Edit(ad, notes, status, stage, appliedOn, timeProvider.GetLocalNow());
        await applications.SaveChangesAsync(cancellationToken);
        return application;
    }
}
