namespace JobManager.Domain.SeedWork;

public sealed class ConflictException(
    string message,
    Exception? innerException = null)
    : DomainException(message, innerException);
