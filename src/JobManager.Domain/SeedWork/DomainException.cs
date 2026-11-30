namespace JobManager.Domain.SeedWork;

public abstract class DomainException(
    string message,
    Exception? innerException = null)
    : Exception(message, innerException);
