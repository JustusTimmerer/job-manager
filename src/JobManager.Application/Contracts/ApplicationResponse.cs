using System.Linq.Expressions;
using JobManager.Domain.Applications;

namespace JobManager.Application.Contracts;

public sealed record ApplicationResponse
{
    private static readonly Func<JobApplication, ApplicationResponse> _from = Projection.Compile();

    public static Expression<Func<JobApplication, ApplicationResponse>>
        Projection =>
        application => new ApplicationResponse
        {
            Id = application.Id,
            Company = application.Company,
            Title = application.Title,
            Location = application.Location,
            Url = application.Url,
            Source = application.Source,
            EmploymentType = application.EmploymentType,
            Salary = application.Salary,
            Description = application.Description,
            Notes = application.Notes,
            Status = application.Status,
            Stage = application.Stage,
            AppliedOn = application.AppliedOn,
            StatusChangedAt = application.StatusChangedAt,
            CreatedAt = application.CreatedAt,
            UpdatedAt = application.UpdatedAt,
        };

    public required long Id { get; init; }

    public required string Company { get; init; }

    public required string Title { get; init; }

    public required string? Location { get; init; }

    public required string? Url { get; init; }

    public required string? Source { get; init; }

    public required string? EmploymentType { get; init; }

    public required string? Salary { get; init; }

    public required string? Description { get; init; }

    public required string? Notes { get; init; }

    public required string Status { get; init; }

    public required string? Stage { get; init; }

    public required DateOnly? AppliedOn { get; init; }

    public required DateTimeOffset StatusChangedAt { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public required DateTimeOffset UpdatedAt { get; init; }

    public static ApplicationResponse From(JobApplication application) => _from(application);
}
