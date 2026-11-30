namespace JobManager.Application.Contracts;

public sealed record DoneRequest
{
    public required bool Done { get; init; }
}
