namespace JobManager.Application.Contracts;

public sealed record OutlookAddinRequest
{
    public required bool On { get; init; }
}
