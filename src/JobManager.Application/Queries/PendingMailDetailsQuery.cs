using JobManager.Application.Captures;
using JobManager.Application.Contracts;
using JobManager.Domain.Mail;

namespace JobManager.Application.Queries;

// A pending mail with the applications that it most likely belongs to.
public sealed class PendingMailDetailsQuery(
    MailCandidatesQuery candidates,
    EarlierMailsQuery earlierMails,
    ApplicationsWithMailQuery applicationsWithMail)
{
    public async Task<PendingMailResponse> ExecuteAsync(PendingMail pending, CancellationToken cancellationToken)
    {
        ParsedMail mail = pending.Mail;
        IReadOnlyList<MailSuggestion> suggestions = MailMatcher.Suggest(
            mail,
            pending.Direction,
            pending.OwnAddresses,
            await candidates.ExecuteAsync(cancellationToken),
            await earlierMails.ExecuteAsync(cancellationToken));
        IReadOnlyList<long> attachedTo = mail.MessageId is null
            ? []
            : await applicationsWithMail.ExecuteAsync(
                mail.MessageId,
                cancellationToken);
        return new PendingMailResponse
        {
            Id = pending.Id,
            Subject = mail.Subject,
            From = mail.From,
            FromName = mail.FromName,
            To = mail.To,
            Cc = mail.Cc,
            Date = mail.Date,
            Direction = pending.Direction,
            BodyText = mail.BodyText,
            AttachmentNames = mail.AttachmentNames,
            FileName = mail.FileName,
            Size = mail.Original.LongLength,
            Suggestions = [.. suggestions.Select(MailSuggestionResponse.From)],
            AttachedTo = attachedTo,
        };
    }
}
