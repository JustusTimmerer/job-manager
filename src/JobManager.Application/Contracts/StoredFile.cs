namespace JobManager.Application.Contracts;

public sealed record StoredFile
{
    public required string FileName { get; init; }

    public required string ContentType { get; init; }

    public required byte[] Data { get; init; }
}
