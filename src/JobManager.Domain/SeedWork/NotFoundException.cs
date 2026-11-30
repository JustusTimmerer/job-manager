namespace JobManager.Domain.SeedWork;

public sealed class NotFoundException(string message) : DomainException(message);
