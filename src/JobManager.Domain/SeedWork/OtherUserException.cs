namespace JobManager.Domain.SeedWork;

public sealed class OtherUserException(string message)
    : DomainException(message);
