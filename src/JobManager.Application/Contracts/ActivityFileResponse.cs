namespace JobManager.Application.Contracts;

public sealed record ActivityFileResponse
{
    public required long Id { get; init; }

    public required long ActivityId { get; init; }

    public required string FileName { get; init; }

    public required string ContentType { get; init; }

    public required long Size { get; init; }
}
