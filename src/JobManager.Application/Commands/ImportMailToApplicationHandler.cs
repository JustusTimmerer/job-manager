using JobManager.Application.Contracts;
using JobManager.Domain.Activities;
using JobManager.Domain.Applications;
using JobManager.Domain.Mail;

namespace JobManager.Application.Commands;

public sealed class ImportMailToApplicationHandler(
    IMailFileReader reader,
    IJobApplicationRepository applications,
    IActivityRepository activities,
    TimeProvider timeProvider)
{
    public async Task<Activity> HandleAsync(
        long applicationId,
        MailImportRequest request,
        CancellationToken cancellationToken)
    {
        ParsedMail mail = reader.Read(request.File.Content, request.FileName, timeProvider.GetUtcNow());
        HashSet<string> ownAddresses = [.. MailMatcher.ExtractAddresses(request.OwnAddresses)];
        string direction = request.Direction ?? mail.DirectionFor(ownAddresses);
        if (!await applications.ExistsAsync(applicationId, cancellationToken))
        {
            throw JobApplicationFailures.NotFound(applicationId);
        }

        if (mail.MessageId is not null
            && await activities.IsMailAttachedAsync(
                applicationId,
                mail.MessageId,
                cancellationToken))
        {
            throw ActivityFailures.MailAlreadyAttached();
        }

        var activity = Activity.FromMail(applicationId, mail, direction, timeProvider.GetLocalNow());
        activities.Add(activity);
        await activities.SaveChangesAsync(cancellationToken);
        return activity;
    }
}
