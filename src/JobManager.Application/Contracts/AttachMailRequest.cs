namespace JobManager.Application.Contracts;

// Without an application id, the mail starts a new application with the new
// company and title.
public sealed record AttachMailRequest
{
    public long? ApplicationId { get; init; }

    public string? NewCompany { get; init => field = RequestText.Clean(value); }

    public string? NewTitle { get; init => field = RequestText.Clean(value); }

    public string? Status { get; init; }

    public string? Stage { get; init; }

    public string? Direction { get; init; }
}
