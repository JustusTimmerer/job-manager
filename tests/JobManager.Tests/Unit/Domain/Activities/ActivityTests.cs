using JobManager.Domain.Activities;
using JobManager.Domain.Mail;
using JobManager.Domain.SeedWork;

namespace JobManager.Tests.Unit.Domain.Activities;

public sealed class ActivityTests
{
    private static readonly DateTimeOffset _now = new(2026, 10, 8, 9, 0, 0, TimeSpan.FromHours(2));
    private static readonly DateTimeOffset _later = new(2026, 10, 9, 9, 0, 0, TimeSpan.FromHours(2));
    private static readonly DateTimeOffset _startsAt = new(2026, 10, 12, 10, 0, 0, TimeSpan.FromHours(2));

    [Fact]
    public void Constructor_Details_StoresThemWithTimesInUtc()
    {
        var activity = new Activity(7, Call(), done: true, _now);

        Assert.Equal(7, activity.ApplicationId);
        Assert.Equal((ActivityKinds.Phone, Directions.Outgoing), (activity.Kind, activity.Direction));
        Assert.Equal(_startsAt, activity.StartsAt);
        Assert.Equal(TimeSpan.Zero, activity.StartsAt.Offset);
        Assert.Equal(_startsAt.AddMinutes(30), activity.EndsAt);
        Assert.Equal(("Call with Anna", "Anna Schmidt"), (activity.Title, activity.Participants));
        Assert.Equal(("Teams", "Ask about the team"), (activity.Location, activity.Notes));
        Assert.True(activity.Done);
        Assert.Equal((_now, _now), (activity.CreatedAt, activity.UpdatedAt));
        Assert.Equal(TimeSpan.Zero, activity.CreatedAt.Offset);
        Assert.Empty(activity.Files);
        Assert.False(activity.HasHtml);
    }

    [Fact]
    public void Constructor_EndBeforeStart_Throws()
    {
        ActivityDetails details = Call() with { EndsAt = _startsAt.AddTicks(-1) };

        Assert.Throws<ArgumentException>(() => new Activity(7, details, done: false, _now));
    }

    [Fact]
    public void Constructor_EndAtStart_IsAllowed()
    {
        var activity = new Activity(7, Call() with { EndsAt = _startsAt }, done: false, _now);

        Assert.Equal(activity.StartsAt, activity.EndsAt);
    }

    [Fact]
    public void Constructor_NoDetails_Throws()
    {
        Assert.Throws<ArgumentNullException>(() => new Activity(7, null!, done: false, _now));
    }

    [Fact]
    public void Edit_NewDetails_ReplacesThemAndKeepsTheMailContent()
    {
        var activity = Activity.FromMail(7, Mail(), Directions.Incoming, _now);
        var details = new ActivityDetails { Kind = ActivityKinds.Note, StartsAt = _startsAt, Title = "Follow-up" };

        activity.Edit(details, _later);

        Assert.Equal((ActivityKinds.Note, null, "Follow-up"), (activity.Kind, activity.Direction, activity.Title));
        Assert.Null(activity.EndsAt);
        Assert.Equal("Wir freuen uns.", activity.Body);
        Assert.Equal("<p>Wir freuen uns.</p>", activity.EmailHtml);
        Assert.Single(activity.Files);
        Assert.Equal(_later, activity.UpdatedAt);
        Assert.Equal(_now, activity.CreatedAt);
    }

    [Fact]
    public void Edit_EndBeforeStart_Throws()
    {
        var activity = new Activity(7, Call(), done: false, _now);

        ActivityDetails endsBeforeStart = Call() with { EndsAt = _startsAt.AddMinutes(-1) };

        Assert.Throws<ArgumentException>(() => activity.Edit(endsBeforeStart, _later));
    }

    [Fact]
    public void MoveTo_OtherApplication_ChangesTheApplicationAndTheUpdateTime()
    {
        var activity = new Activity(7, Call(), done: false, _now);

        activity.MoveTo(8, _later);

        Assert.Equal((8, _later), (activity.ApplicationId, activity.UpdatedAt));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void SetDone_Value_StoresItAndTheUpdateTime(bool done)
    {
        var activity = new Activity(7, Call(), done: !done, _now);

        activity.SetDone(done, _later);

        Assert.Equal((done, _later), (activity.Done, activity.UpdatedAt));
    }

    [Fact]
    public void FromMail_IncomingMail_StoresTheMailWithTheSenderAsParticipant()
    {
        var activity = Activity.FromMail(7, Mail(), Directions.Incoming, _now);

        Assert.Equal((ActivityKinds.Email, Directions.Incoming), (activity.Kind, activity.Direction));
        Assert.Equal(new DateTimeOffset(2026, 10, 7, 8, 15, 0, TimeSpan.Zero), activity.StartsAt);
        Assert.Null(activity.EndsAt);
        Assert.Equal("Termin bestätigt", activity.Title);
        Assert.Equal("Anna Schmidt <anna@contoso.example>", activity.Participants);
        Assert.Equal("Anna Schmidt <anna@contoso.example>", activity.EmailFrom);
        Assert.Equal(("me@example.com", "bob@contoso.example"), (activity.EmailTo, activity.EmailCc));
        Assert.Equal("termin@contoso.example", activity.EmailMessageId);
        Assert.Equal("Wir freuen uns.", activity.Body);
        Assert.True(activity.HasHtml);
        Assert.Equal("Agenda.pdf\nAnfahrt.pdf", activity.EmailAttachments);
        Assert.False(activity.Done);
        ActivityFile file = Assert.Single(activity.Files);
        Assert.Equal(("Termin.eml", "message/rfc822", 3L), (file.FileName, file.ContentType, file.Size));
        Assert.Equal(_now, file.CreatedAt);
    }

    [Fact]
    public void FromMail_OutgoingMail_UsesTheRecipientsAsParticipants()
    {
        var activity = Activity.FromMail(7, Mail(), Directions.Outgoing, _now);

        Assert.Equal("me@example.com", activity.Participants);
    }

    [Fact]
    public void FromMail_NoAttachments_StoresNoAttachmentList()
    {
        var activity = Activity.FromMail(7, Mail(attachments: []), Directions.Incoming, _now);

        Assert.Null(activity.EmailAttachments);
    }

    [Theory]
    [InlineData(null, "anna@contoso.example", "anna@contoso.example")]
    [InlineData(null, null, null)]
    public void FromMail_Sender_BuildsTheParticipant(string? name, string? address, string? participant)
    {
        var activity = Activity.FromMail(7, Mail(fromName: name, from: address), Directions.Incoming, _now);

        Assert.Equal(participant, activity.Participants);
    }

    [Fact]
    public void FromMail_SenderNameWithoutAddress_StoresTheNameAsSender()
    {
        var activity = Activity.FromMail(7, Mail(fromName: "Anna Schmidt", from: null), Directions.Incoming, _now);

        Assert.Equal(("Anna Schmidt", "Anna Schmidt"), (activity.EmailFrom, activity.Participants));
    }

    [Fact]
    public void FromMail_UnknownDirection_Throws()
    {
        Assert.Throws<ArgumentException>(() => Activity.FromMail(7, Mail(), "sideways", _now));
    }

    [Fact]
    public void FromMail_NoMail_Throws()
    {
        Assert.Throws<ArgumentNullException>(() => Activity.FromMail(7, null!, Directions.Incoming, _now));
    }

    [Theory]
    [InlineData(" ", MailContentTypes.Eml)]
    [InlineData("Termin.eml", " ")]
    public void FromMail_BlankFileNameOrContentType_Throws(string fileName, string contentType)
    {
        ParsedMail mail = Mail(fileName: fileName, contentType: contentType);

        Assert.Throws<ArgumentException>(() => Activity.FromMail(7, mail, Directions.Incoming, _now));
    }

    [Fact]
    public void FromMail_NoFileContent_Throws()
    {
        var mail = new ParsedMail
        {
            Subject = "Termin bestätigt",
            AttachmentNames = [],
            FileName = "Termin.eml",
            ContentType = MailContentTypes.Eml,
            Original = null!,
        };

        Assert.Throws<ArgumentNullException>(() => Activity.FromMail(7, mail, Directions.Incoming, _now));
    }

    [Theory]
    [InlineData(MailContentTypes.Eml)]
    [InlineData(MailContentTypes.Msg)]
    public void MailFile_FileOfAnImportedMail_ReturnsTheFile(string contentType)
    {
        var activity = Activity.FromMail(7, Mail(contentType: contentType), Directions.Incoming, _now);
        ActivityFile file = Assert.Single(activity.Files);

        Assert.Same(file, activity.MailFile(file.Id));
    }

    [Fact]
    public void MailFile_FileThatIsNotAMail_ThrowsConflict()
    {
        var activity = Activity.FromMail(7, Mail(contentType: "text/plain"), Directions.Incoming, _now);

        ConflictException error = Assert.Throws<ConflictException>(() => activity.MailFile(activity.Files[0].Id));
        Assert.Equal("Only mail files can be opened directly.", error.Message);
    }

    private static ActivityDetails Call() => new()
    {
        Kind = ActivityKinds.Phone,
        Direction = Directions.Outgoing,
        StartsAt = _startsAt,
        EndsAt = _startsAt.AddMinutes(30),
        Title = "Call with Anna",
        Participants = "Anna Schmidt",
        Location = "Teams",
        Notes = "Ask about the team",
    };

    private static ParsedMail Mail(
        string? fromName = "Anna Schmidt",
        string? from = "anna@contoso.example",
        string[]? attachments = null,
        string fileName = "Termin.eml",
        string contentType = MailContentTypes.Eml) => new()
        {
            Subject = "Termin bestätigt",
            From = from,
            FromName = fromName,
            To = "me@example.com",
            Cc = "bob@contoso.example",
            Date = new DateTimeOffset(
                2026,
                10,
                7,
                10,
                15,
                0,
                TimeSpan.FromHours(2)),
            MessageId = "termin@contoso.example",
            BodyText = "Wir freuen uns.",
            BodyHtml = "<p>Wir freuen uns.</p>",
            AttachmentNames = attachments ?? ["Agenda.pdf", "Anfahrt.pdf"],
            FileName = fileName,
            ContentType = contentType,
            Original = [1, 2, 3],
        };
}
