namespace JobManager.Application.Contracts;

public sealed record InfoResponse
{
    public required string DatabasePath { get; init; }

    public required string? ExtensionDirectory { get; init; }

    public required bool? SystemDark { get; init; }
}
