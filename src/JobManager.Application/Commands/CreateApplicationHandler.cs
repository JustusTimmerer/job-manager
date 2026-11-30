using JobManager.Domain.Applications;

namespace JobManager.Application.Commands;

public sealed class CreateApplicationHandler(IJobApplicationRepository applications, TimeProvider timeProvider)
{
    public async Task<JobApplication> HandleAsync(
        JobAd ad,
        string? notes,
        string status,
        string? stage,
        DateOnly? appliedOn,
        CancellationToken cancellationToken)
    {
        var application = new JobApplication(ad, notes, status, stage, appliedOn, timeProvider.GetLocalNow());
        applications.Add(application);
        await applications.SaveChangesAsync(cancellationToken);
        return application;
    }
}
