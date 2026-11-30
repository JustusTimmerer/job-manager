namespace JobManager.Application.Contracts;

// A job ad that the browser extension read from a page. The user completes it
// before saving.
public sealed record JobCapture
{
    public string? Company { get; init; }

    public string? Title { get; init; }

    public string? Location { get; init; }

    public string? Url { get; init; }

    public string? Source { get; init; }

    public string? EmploymentType { get; init; }

    public string? Salary { get; init; }

    public string? Description { get; init; }
}
