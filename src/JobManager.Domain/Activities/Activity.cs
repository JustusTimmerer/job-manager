using System.Diagnostics.CodeAnalysis;
using JobManager.Domain.Mail;

namespace JobManager.Domain.Activities;

public sealed class Activity
{
    private readonly List<ActivityFile> _files = [];

    public Activity(long applicationId, ActivityDetails details, bool done, DateTimeOffset localNow)
    {
        DateTimeOffset now = localNow.ToUniversalTime();
        ApplicationId = applicationId;
        Describe(details);
        Done = done;
        CreatedAt = now;
        UpdatedAt = now;
    }

    [SuppressMessage(
        "Major Code Smell",
        "S1144:Unused private types or members should be removed",
        Justification =
            "EF Core materializes the entity through this constructor.")]
    private Activity(long id, long applicationId, string kind, string title)
    {
        Id = id;
        ApplicationId = applicationId;
        Kind = kind;
        Title = title;
    }

    [SuppressMessage(
        "Major Code Smell",
        "S1144:Unused private types or members should be removed",
        Justification = "EF Core writes the key that SQLite generates.")]
    public long Id { get; private set; }

    public long ApplicationId { get; private set; }

    public string Kind { get; private set; }

    public string? Direction { get; private set; }

    public DateTimeOffset StartsAt { get; private set; }

    public DateTimeOffset? EndsAt { get; private set; }

    public string Title { get; private set; }

    public string? Participants { get; private set; }

    public string? Location { get; private set; }

    public string? Notes { get; private set; }

    public string? Body { get; private set; }

    public bool Done { get; private set; }

    public string? EmailFrom { get; private set; }

    public string? EmailTo { get; private set; }

    public string? EmailCc { get; private set; }

    public string? EmailMessageId { get; private set; }

    public string? EmailHtml { get; private set; }

    public string? EmailAttachments { get; private set; }

    public bool HasHtml => EmailHtml is not null;

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public IReadOnlyList<ActivityFile> Files => _files;

    public static Activity FromMail(long applicationId, ParsedMail mail, string direction, DateTimeOffset localNow)
    {
        ArgumentNullException.ThrowIfNull(mail);
        string? sender = Sender(mail);
        var details = new ActivityDetails
        {
            Kind = ActivityKinds.Email,
            Direction = direction,
            StartsAt = mail.Date.ToUniversalTime(),
            Title = mail.Subject,
            Participants = direction == Directions.Outgoing ? mail.To : sender,
        };
        var activity = new Activity(applicationId, details, done: false, localNow)
        {
            Body = mail.BodyText,
            EmailFrom = sender,
            EmailTo = mail.To,
            EmailCc = mail.Cc,
            EmailMessageId = mail.MessageId,
            EmailHtml = mail.BodyHtml,
            EmailAttachments = mail.AttachmentNames.Length == 0
                ? null
                : string.Join('\n', mail.AttachmentNames),
        };
        activity._files.Add(new ActivityFile(mail.FileName, mail.ContentType, mail.Original, activity.CreatedAt));
        return activity;
    }

    // The imported mail content stays as it was.
    public void Edit(ActivityDetails details, DateTimeOffset localNow)
    {
        Describe(details);
        UpdatedAt = localNow.ToUniversalTime();
    }

    public void MoveTo(long applicationId, DateTimeOffset localNow)
    {
        ApplicationId = applicationId;
        UpdatedAt = localNow.ToUniversalTime();
    }

    public void SetDone(bool done, DateTimeOffset localNow)
    {
        Done = done;
        UpdatedAt = localNow.ToUniversalTime();
    }

    // Only a mail file opens in the mail program.
    public ActivityFile MailFile(long fileId)
    {
        ActivityFile file = _files.Single(file => file.Id == fileId);
        return file.IsMail ? file : throw ActivityFailures.FileIsNotMail();
    }

    private static string? Sender(ParsedMail mail) => (mail.FromName, mail.From) switch
    {
        (null, var address) => address,
        (var name, null) => name,
        (var name, var address) => $"{name} <{address}>",
    };

    [MemberNotNull(nameof(Kind), nameof(Title))]
    private void Describe(ActivityDetails details)
    {
        ArgumentNullException.ThrowIfNull(details);
        if (details.EndsAt < details.StartsAt)
        {
            throw new ArgumentException("An activity cannot end before it starts.", nameof(details));
        }

        Kind = details.Kind;
        Direction = details.Direction;
        StartsAt = details.StartsAt.ToUniversalTime();
        EndsAt = details.EndsAt?.ToUniversalTime();
        Title = details.Title;
        Participants = details.Participants;
        Location = details.Location;
        Notes = details.Notes;
    }
}
