using JobManager.Application.Captures;
using JobManager.Application.Contracts;
using JobManager.Domain.Activities;
using JobManager.Domain.Applications;
using JobManager.Domain.SeedWork;

namespace JobManager.Application.Commands;

public sealed class AttachMailHandler(
    CaptureInbox inbox,
    IJobApplicationRepository applications,
    IActivityRepository activities,
    IUnitOfWork unitOfWork,
    TimeProvider timeProvider)
{
    // The change of the application and the mail are saved together, or neither
    // is.
    public async Task<Activity> HandleAsync(
        Guid pendingId,
        AttachMailRequest request,
        CancellationToken cancellationToken)
    {
        PendingMail pending = inbox.ClaimMail(pendingId) ?? throw PendingMailFailures.NotAvailable(inbox, pendingId);
        bool attached = false;
        try
        {
            Activity activity = await AttachAsync(pending, request, cancellationToken);
            attached = true;
            return activity;
        }
        finally
        {
            if (attached)
            {
                inbox.CompleteMail(pendingId);
            }
            else
            {
                inbox.ReleaseMail(pendingId);
            }
        }
    }

    private Task<Activity> AttachAsync(
        PendingMail pending,
        AttachMailRequest request,
        CancellationToken cancellationToken)
    {
        DateTimeOffset localNow = timeProvider.GetLocalNow();
        return unitOfWork.ExecuteAsync(
            async () =>
            {
                long applicationId = request.ApplicationId is { } existing
                    ? await UpdateExistingAsync(
                        existing,
                        pending,
                        request,
                        localNow,
                        cancellationToken)
                    : await CreateNewAsync(
                        request,
                        localNow,
                        cancellationToken);
                string direction = request.Direction ?? pending.Direction;
                var mail = Activity.FromMail(applicationId, pending.Mail, direction, localNow);
                activities.Add(mail);
                await activities.SaveChangesAsync(cancellationToken);
                return mail;
            },
            cancellationToken);
    }

    private async Task<long> UpdateExistingAsync(
        long applicationId,
        PendingMail pending,
        AttachMailRequest request,
        DateTimeOffset localNow,
        CancellationToken cancellationToken)
    {
        JobApplication application =
            await applications.FindAsync(applicationId, cancellationToken)
            ?? throw JobApplicationFailures.NotFound(applicationId);
        if (pending.Mail.MessageId is not null
            && await activities.IsMailAttachedAsync(
                applicationId,
                pending.Mail.MessageId,
                cancellationToken))
        {
            throw ActivityFailures.MailAlreadyAttached();
        }

        if (request.Status is not null)
        {
            application.ChangeStatus(request.Status, localNow);
        }

        if (request.Stage is not null)
        {
            application.ChangeStage(request.Stage, localNow);
        }

        await applications.SaveChangesAsync(cancellationToken);
        return applicationId;
    }

    // A mail about a new application usually means that the user applied.
    private async Task<long> CreateNewAsync(
        AttachMailRequest request,
        DateTimeOffset localNow,
        CancellationToken cancellationToken)
    {
        string status = request.Status ?? Statuses.InProgress;
        string? stage = request.Stage ?? (status == Statuses.InProgress ? Stages.Applied : null);
        var ad = new JobAd
        {
            Company = request.NewCompany
                ?? throw new InvalidOperationException(
                    "The input was not validated."),
            Title = request.NewTitle
                ?? throw new InvalidOperationException(
                    "The input was not validated."),
        };
        var application = new JobApplication(ad, notes: null, status, stage, appliedOn: null, localNow);
        applications.Add(application);
        await applications.SaveChangesAsync(cancellationToken);
        return application.Id;
    }
}
