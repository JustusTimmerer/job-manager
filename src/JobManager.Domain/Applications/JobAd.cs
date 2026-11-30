namespace JobManager.Domain.Applications;

public sealed record JobAd
{
    public required string Company
    {
        get;
        init
        {
            ArgumentException.ThrowIfNullOrWhiteSpace(value);
            field = value;
        }
    }

    public required string Title
    {
        get;
        init
        {
            ArgumentException.ThrowIfNullOrWhiteSpace(value);
            field = value;
        }
    }

    public string? Location { get; init; }

    public string? Url { get; init; }

    public string? Source { get; init; }

    public string? EmploymentType { get; init; }

    public string? Salary { get; init; }

    public string? Description { get; init; }
}
