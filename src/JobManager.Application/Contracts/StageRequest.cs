namespace JobManager.Application.Contracts;

// No stage clears the stage.
public sealed record StageRequest
{
    public string? Stage { get; init => field = RequestText.Clean(value); }
}
