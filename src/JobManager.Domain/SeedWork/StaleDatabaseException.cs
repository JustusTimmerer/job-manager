namespace JobManager.Domain.SeedWork;

public sealed class StaleDatabaseException(string message)
    : DomainException(message);
