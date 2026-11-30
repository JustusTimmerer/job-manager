using JobManager.Domain.Activities;
using JobManager.Domain.Mail;
using JobManager.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Application.Queries;

public sealed class EarlierMailsQuery(JobManagerDbContext context)
{
    public async Task<IReadOnlyList<EarlierMail>> ExecuteAsync(CancellationToken cancellationToken)
    {
        var mails = await context.Activities
            .AsNoTracking()
            .Where(activity => activity.Kind == ActivityKinds.Email)
            .OrderBy(activity => activity.Id)
            .Select(activity => new
            {
                activity.ApplicationId,
                activity.EmailFrom,
                activity.EmailTo,
                activity.EmailCc,
            })
            .ToListAsync(cancellationToken);
        return
        [
            .. mails.Select(mail => new EarlierMail(
                mail.ApplicationId,
                mail.EmailFrom,
                Recipients(mail.EmailTo, mail.EmailCc))),
        ];
    }

    private static string? Recipients(string? to, string? cc) =>
        to is null && cc is null
            ? null
            : string.Join(';', new[] { to, cc }.OfType<string>());
}
