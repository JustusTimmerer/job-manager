using System.Globalization;
using JobManager.Domain.Applications;

namespace JobManager.Application.Contracts;

public sealed record ApplicationRequest
{
    public const string DateFormat = "yyyy-MM-dd";

    public required string Company { get; init => field = value.Trim(); }

    public required string Title { get; init => field = value.Trim(); }

    public string? Location { get; init => field = RequestText.Clean(value); }

    public string? Url { get; init => field = RequestText.Clean(value); }

    public string? Source { get; init => field = RequestText.Clean(value); }

    public string? EmploymentType { get; init => field = RequestText.Clean(value); }

    public string? Salary { get; init => field = RequestText.Clean(value); }

    public string? Description { get; init => field = RequestText.Clean(value); }

    public string? Notes { get; init => field = RequestText.Clean(value); }

    public string Status
    {
        get;
        init => field = RequestText.Clean(value) ?? Statuses.Bookmarked;
    } = Statuses.Bookmarked;

    public string? Stage { get; init => field = RequestText.Clean(value); }

    public string? AppliedOn { get; init => field = RequestText.Clean(value); }

    public JobAd ToJobAd() => new()
    {
        Company = Company,
        Title = Title,
        Location = Location,
        Url = Url,
        Source = Source,
        EmploymentType = EmploymentType,
        Salary = Salary,
        Description = Description,
    };

    public DateOnly? AppliedOnDate() =>
        AppliedOn is null
            ? null
            : DateOnly.ParseExact(
                AppliedOn,
                DateFormat,
                CultureInfo.InvariantCulture);
}
