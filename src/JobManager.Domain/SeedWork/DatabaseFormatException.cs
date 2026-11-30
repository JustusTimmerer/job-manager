namespace JobManager.Domain.SeedWork;

public sealed class DatabaseFormatException(
    string message,
    Exception? innerException = null)
    : DomainException(message, innerException);
