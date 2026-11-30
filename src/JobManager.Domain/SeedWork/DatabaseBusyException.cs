namespace JobManager.Domain.SeedWork;

public sealed class DatabaseBusyException(string message)
    : DomainException(message);
