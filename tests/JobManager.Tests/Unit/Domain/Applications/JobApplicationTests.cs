using JobManager.Domain.Applications;

namespace JobManager.Tests.Unit.Domain.Applications;

public sealed class JobApplicationTests
{
    private static readonly DateTimeOffset _created = new(2026, 10, 8, 0, 30, 0, TimeSpan.FromHours(2));
    private static readonly DateTimeOffset _edited = new(2026, 10, 9, 0, 15, 0, TimeSpan.FromHours(2));

    [Fact]
    public void Constructor_JobAdAndStatus_StoresTheAdAndRecordsTheStatusInUtc()
    {
        var application = new JobApplication(Ad(), "Call back on Monday", Statuses.Bookmarked, null, null, _created);

        Assert.Equal(("Contoso GmbH", "Senior .NET Developer"), (application.Company, application.Title));
        Assert.Equal(("Hamburg", "https://jobs.example/contoso"), (application.Location, application.Url));
        Assert.Equal(("StepStone", "Vollzeit"), (application.Source, application.EmploymentType));
        Assert.Equal(("80.000 EUR", "Build things."), (application.Salary, application.Description));
        Assert.Equal("Call back on Monday", application.Notes);
        Assert.Equal((Statuses.Bookmarked, null), (application.Status, application.Stage));
        Assert.Null(application.AppliedOn);
        DateTimeOffset utc = _created.ToUniversalTime();
        Assert.Equal((utc, utc, utc), (application.StatusChangedAt, application.CreatedAt, application.UpdatedAt));
        Assert.Equal(TimeSpan.Zero, application.CreatedAt.Offset);
        HistoryEntry entry = Assert.Single(application.History);
        Assert.Equal((HistoryFields.Status, Statuses.Bookmarked, utc), (entry.Field, entry.Value, entry.ChangedAt));
    }

    [Fact]
    public void Constructor_Stage_RecordsTheStatusThenTheStage()
    {
        var application = new JobApplication(Ad(), null, Statuses.InProgress, Stages.Interview1, null, _created);

        Assert.Equal(
            [
                (HistoryFields.Status, Statuses.InProgress),
                (HistoryFields.Stage, Stages.Interview1),
            ],
            application.History.Select(entry => (entry.Field, entry.Value)));
    }

    [Fact]
    public void Constructor_StageAppliedWithoutDate_SetsTheLocalDateOfToday()
    {
        var application = new JobApplication(Ad(), null, Statuses.InProgress, Stages.Applied, null, _created);

        Assert.Equal(new DateOnly(2026, 10, 8), application.AppliedOn);
    }

    [Fact]
    public void Constructor_StageAppliedWithDate_KeepsTheDate()
    {
        var appliedOn = new DateOnly(2026, 9, 30);

        var application = new JobApplication(Ad(), null, Statuses.InProgress, Stages.Applied, appliedOn, _created);

        Assert.Equal(appliedOn, application.AppliedOn);
    }

    [Fact]
    public void Constructor_OtherStageWithoutDate_LeavesTheDateEmpty()
    {
        var application = new JobApplication(Ad(), null, Statuses.InProgress, Stages.Interview1, null, _created);

        Assert.Null(application.AppliedOn);
    }

    [Theory]
    [InlineData("")]
    [InlineData("applied")]
    [InlineData("Bookmarked")]
    public void Constructor_UnknownStatus_Throws(string status)
    {
        Assert.Throws<ArgumentException>(() => new JobApplication(Ad(), null, status, null, null, _created));
    }

    [Theory]
    [InlineData("")]
    [InlineData("inprogress")]
    [InlineData("Applied")]
    public void Constructor_UnknownStage_Throws(string stage)
    {
        Assert.Throws<ArgumentException>(
            () => new JobApplication(
                Ad(),
                null,
                Statuses.InProgress,
                stage,
                null,
                _created));
    }

    [Fact]
    public void Constructor_NoJobAd_Throws()
    {
        Assert.Throws<ArgumentNullException>(
            () => new JobApplication(
                null!,
                null,
                Statuses.Bookmarked,
                null,
                null,
                _created));
    }

    [Fact]
    public void Edit_StatusAndStageChange_RecordsBothAndMovesTheChangeTime()
    {
        JobApplication application = Bookmarked();
        JobAd ad = Ad() with { Title = "Lead .NET Developer", Location = null };

        application.Edit(ad, "Second round", Statuses.InProgress, Stages.Interview2, null, _edited);

        DateTimeOffset utc = _edited.ToUniversalTime();
        Assert.Equal(
            ("Lead .NET Developer", null, "Second round"),
            (application.Title, application.Location, application.Notes));
        Assert.Equal((Statuses.InProgress, Stages.Interview2), (application.Status, application.Stage));
        Assert.Equal((utc, utc), (application.StatusChangedAt, application.UpdatedAt));
        Assert.Equal(_created.ToUniversalTime(), application.CreatedAt);
        Assert.Equal(
            [
                (HistoryFields.Status, Statuses.Bookmarked),
                (HistoryFields.Status, Statuses.InProgress),
                (HistoryFields.Stage, Stages.Interview2),
            ],
            application.History.Select(entry => (entry.Field, entry.Value)));
    }

    [Fact]
    public void Edit_OnlyTheStageChanges_MovesTheChangeTime()
    {
        var application = new JobApplication(Ad(), null, Statuses.InProgress, Stages.Applied, null, _created);

        application.Edit(Ad(), null, Statuses.InProgress, Stages.Interview1, null, _edited);

        Assert.Equal(_edited.ToUniversalTime(), application.StatusChangedAt);
    }

    [Fact]
    public void Edit_SameStatusAndStage_ChangesOnlyTheUpdateTime()
    {
        JobApplication application = Bookmarked();

        application.Edit(Ad() with { Salary = null }, null, Statuses.Bookmarked, null, null, _edited);

        Assert.Null(application.Salary);
        Assert.Equal(_created.ToUniversalTime(), application.StatusChangedAt);
        Assert.Equal(_edited.ToUniversalTime(), application.UpdatedAt);
        Assert.Single(application.History);
    }

    [Fact]
    public void Edit_StageCleared_RecordsAnEmptyStage()
    {
        var application = new JobApplication(Ad(), null, Statuses.InProgress, Stages.Offer, null, _created);

        application.Edit(Ad(), null, Statuses.InProgress, null, null, _edited);

        Assert.Null(application.Stage);
        HistoryEntry last = application.History[^1];
        Assert.Equal((HistoryFields.Stage, string.Empty), (last.Field, last.Value));
    }

    [Fact]
    public void Edit_NoDateAndStageNotApplied_ClearsTheDate()
    {
        var application = new JobApplication(Ad(), null, Statuses.InProgress, Stages.Applied, null, _created);

        application.Edit(Ad(), null, Statuses.InProgress, Stages.Interview1, null, _edited);

        Assert.Null(application.AppliedOn);
    }

    [Fact]
    public void Edit_NoDateAndStageApplied_SetsTheLocalDateOfTheEdit()
    {
        JobApplication application = Bookmarked();

        application.Edit(Ad(), null, Statuses.InProgress, Stages.Applied, null, _edited);

        Assert.Equal(new DateOnly(2026, 10, 9), application.AppliedOn);
    }

    [Fact]
    public void Edit_UnknownStatus_Throws()
    {
        JobApplication application = Bookmarked();

        Assert.Throws<ArgumentException>(() => application.Edit(Ad(), null, "offer", null, null, _edited));
    }

    [Fact]
    public void ChangeStatus_NewStatus_RecordsItAndMovesBothTimes()
    {
        JobApplication application = Bookmarked();

        application.ChangeStatus(Statuses.Rejected, _edited);

        DateTimeOffset utc = _edited.ToUniversalTime();
        Assert.Equal(Statuses.Rejected, application.Status);
        Assert.Equal((utc, utc), (application.StatusChangedAt, application.UpdatedAt));
        HistoryEntry last = application.History[^1];
        Assert.Equal((HistoryFields.Status, Statuses.Rejected, utc), (last.Field, last.Value, last.ChangedAt));
    }

    [Fact]
    public void ChangeStatus_SameStatus_ChangesNothing()
    {
        JobApplication application = Bookmarked();

        application.ChangeStatus(Statuses.Bookmarked, _edited);

        Assert.Equal(_created.ToUniversalTime(), application.UpdatedAt);
        Assert.Single(application.History);
    }

    [Fact]
    public void ChangeStatus_UnknownStatus_Throws()
    {
        JobApplication application = Bookmarked();

        Assert.Throws<ArgumentException>(() => application.ChangeStatus("interview1", _edited));
    }

    [Fact]
    public void ChangeStage_StageApplied_SetsTheDateOnlyWhenItIsEmpty()
    {
        JobApplication withoutDate = Bookmarked();
        var withDate = new JobApplication(Ad(), null, Statuses.InProgress, null, new DateOnly(2026, 9, 1), _created);

        withoutDate.ChangeStage(Stages.Applied, _edited);
        withDate.ChangeStage(Stages.Applied, _edited);

        Assert.Equal(new DateOnly(2026, 10, 9), withoutDate.AppliedOn);
        Assert.Equal(new DateOnly(2026, 9, 1), withDate.AppliedOn);
    }

    [Fact]
    public void ChangeStage_NewStage_RecordsItAndMovesBothTimes()
    {
        JobApplication application = Bookmarked();

        application.ChangeStage(Stages.Assessment, _edited);

        DateTimeOffset utc = _edited.ToUniversalTime();
        Assert.Equal(Stages.Assessment, application.Stage);
        Assert.Equal((utc, utc), (application.StatusChangedAt, application.UpdatedAt));
        HistoryEntry last = application.History[^1];
        Assert.Equal((HistoryFields.Stage, Stages.Assessment), (last.Field, last.Value));
    }

    [Fact]
    public void ChangeStage_Cleared_RecordsAnEmptyStageAndKeepsTheDate()
    {
        var application = new JobApplication(Ad(), null, Statuses.InProgress, Stages.Applied, null, _created);

        application.ChangeStage(null, _edited);

        Assert.Null(application.Stage);
        Assert.Equal(new DateOnly(2026, 10, 8), application.AppliedOn);
        HistoryEntry last = application.History[^1];
        Assert.Equal((HistoryFields.Stage, string.Empty), (last.Field, last.Value));
    }

    [Fact]
    public void ChangeStage_SameStage_ChangesNothing()
    {
        var application = new JobApplication(Ad(), null, Statuses.InProgress, Stages.Onsite, null, _created);

        application.ChangeStage(Stages.Onsite, _edited);

        Assert.Equal(_created.ToUniversalTime(), application.UpdatedAt);
        Assert.Equal(2, application.History.Count);
    }

    [Fact]
    public void ChangeStage_UnknownStage_Throws()
    {
        JobApplication application = Bookmarked();

        Assert.Throws<ArgumentException>(() => application.ChangeStage("rejected", _edited));
    }

    private static JobApplication Bookmarked() =>
        new(Ad(), null, Statuses.Bookmarked, null, null, _created);

    private static JobAd Ad() => new()
    {
        Company = "Contoso GmbH",
        Title = "Senior .NET Developer",
        Location = "Hamburg",
        Url = "https://jobs.example/contoso",
        Source = "StepStone",
        EmploymentType = "Vollzeit",
        Salary = "80.000 EUR",
        Description = "Build things.",
    };
}
