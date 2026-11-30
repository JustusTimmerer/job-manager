namespace JobManager.Domain.SeedWork;

public sealed class MailFormatException(
    string message,
    Exception? innerException = null)
    : DomainException(message, innerException);
