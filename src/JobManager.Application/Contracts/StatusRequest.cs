namespace JobManager.Application.Contracts;

public sealed record StatusRequest
{
    public required string Status { get; init; }
}
