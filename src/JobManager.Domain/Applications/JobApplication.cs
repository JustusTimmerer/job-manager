using System.Diagnostics.CodeAnalysis;

namespace JobManager.Domain.Applications;

public sealed class JobApplication
{
    private readonly List<HistoryEntry> _history = [];

    public JobApplication(
        JobAd ad,
        string? notes,
        string status,
        string? stage,
        DateOnly? appliedOn,
        DateTimeOffset localNow)
    {
        DateTimeOffset now = localNow.ToUniversalTime();
        Describe(ad, notes);
        AssignStatus(status);
        AssignStage(stage);
        AppliedOn = appliedOn ?? AppliedToday(stage, localNow);
        StatusChangedAt = now;
        CreatedAt = now;
        UpdatedAt = now;
        _history.Add(new HistoryEntry(HistoryFields.Status, status, now));
        if (stage is not null)
        {
            _history.Add(new HistoryEntry(HistoryFields.Stage, stage, now));
        }
    }

    [SuppressMessage(
        "Major Code Smell",
        "S1144:Unused private types or members should be removed",
        Justification =
            "EF Core materializes the entity through this constructor.")]
    private JobApplication(long id, string company, string title, string status)
    {
        Id = id;
        Company = company;
        Title = title;
        Status = status;
    }

    [SuppressMessage(
        "Major Code Smell",
        "S1144:Unused private types or members should be removed",
        Justification = "EF Core writes the key that SQLite generates.")]
    public long Id { get; private set; }

    public string Company { get; private set; }

    public string Title { get; private set; }

    public string? Location { get; private set; }

    public string? Url { get; private set; }

    public string? Source { get; private set; }

    public string? EmploymentType { get; private set; }

    public string? Salary { get; private set; }

    public string? Description { get; private set; }

    public string? Notes { get; private set; }

    public string Status { get; private set; }

    public string? Stage { get; private set; }

    public DateOnly? AppliedOn { get; private set; }

    public DateTimeOffset StatusChangedAt { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public IReadOnlyList<HistoryEntry> History => _history;

    public void Edit(
        JobAd ad,
        string? notes,
        string status,
        string? stage,
        DateOnly? appliedOn,
        DateTimeOffset localNow)
    {
        DateTimeOffset now = localNow.ToUniversalTime();
        bool statusChanged = Status != status;
        bool stageChanged = Stage != stage;
        Describe(ad, notes);
        AssignStatus(status);
        AssignStage(stage);
        AppliedOn = appliedOn ?? AppliedToday(stage, localNow);
        UpdatedAt = now;
        if (statusChanged || stageChanged)
        {
            StatusChangedAt = now;
        }

        if (statusChanged)
        {
            _history.Add(new HistoryEntry(HistoryFields.Status, status, now));
        }

        if (stageChanged)
        {
            _history.Add(new HistoryEntry(HistoryFields.Stage, stage ?? string.Empty, now));
        }
    }

    public void ChangeStatus(string status, DateTimeOffset localNow)
    {
        if (Status == status)
        {
            return;
        }

        DateTimeOffset now = localNow.ToUniversalTime();
        AssignStatus(status);
        StatusChangedAt = now;
        UpdatedAt = now;
        _history.Add(new HistoryEntry(HistoryFields.Status, status, now));
    }

    public void ChangeStage(string? stage, DateTimeOffset localNow)
    {
        if (Stage == stage)
        {
            return;
        }

        DateTimeOffset now = localNow.ToUniversalTime();
        AssignStage(stage);
        AppliedOn ??= AppliedToday(stage, localNow);
        StatusChangedAt = now;
        UpdatedAt = now;
        _history.Add(new HistoryEntry(HistoryFields.Stage, stage ?? string.Empty, now));
    }

    // Reaching the stage "applied" without a date means that the user applied
    // today.
    private static DateOnly? AppliedToday(
        string? stage,
        DateTimeOffset localNow) =>
        stage == Stages.Applied
            ? DateOnly.FromDateTime(localNow.DateTime)
            : null;

    [MemberNotNull(nameof(Company), nameof(Title))]
    private void Describe(JobAd ad, string? notes)
    {
        ArgumentNullException.ThrowIfNull(ad);
        Company = ad.Company;
        Title = ad.Title;
        Location = ad.Location;
        Url = ad.Url;
        Source = ad.Source;
        EmploymentType = ad.EmploymentType;
        Salary = ad.Salary;
        Description = ad.Description;
        Notes = notes;
    }

    [MemberNotNull(nameof(Status))]
    private void AssignStatus(string status)
    {
        if (!Statuses.IsKnown(status))
        {
            throw new ArgumentException($"The status '{status}' is not known.", nameof(status));
        }

        Status = status;
    }

    private void AssignStage(string? stage)
    {
        if (stage is not null && !Stages.IsKnown(stage))
        {
            throw new ArgumentException($"The stage '{stage}' is not known.", nameof(stage));
        }

        Stage = stage;
    }
}
