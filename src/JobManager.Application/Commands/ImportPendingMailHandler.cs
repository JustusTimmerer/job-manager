using JobManager.Application.Captures;
using JobManager.Application.Contracts;
using JobManager.Application.SideWork;
using JobManager.Domain.Mail;

namespace JobManager.Application.Commands;

public sealed class ImportPendingMailHandler(
    IMailFileReader reader,
    CaptureInbox inbox,
    WindowNotifications window,
    TimeProvider timeProvider)
{
    public Task<PendingMail> HandleAsync(
        MailImportRequest request,
        CancellationToken cancellationToken)
    {
        ParsedMail mail = reader.Read(request.File.Content, request.FileName, timeProvider.GetUtcNow());
        HashSet<string> ownAddresses = [.. MailMatcher.ExtractAddresses(request.OwnAddresses)];
        string direction = request.Direction ?? mail.DirectionFor(ownAddresses);
        PendingMail pending = inbox.AddMail(mail, direction, ownAddresses);
        window.BringToFront();
        return Task.FromResult(pending);
    }
}
