namespace JobManager.Domain.SeedWork;

public sealed class ForeignOriginException(string message)
    : DomainException(message);
