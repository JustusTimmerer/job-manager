namespace JobManager.Domain.SeedWork;

public sealed class ForeignCallerException(string message)
    : DomainException(message);
