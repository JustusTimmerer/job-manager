namespace JobManager.Domain.SeedWork;

public sealed class DesktopUnavailableException(
    string message,
    Exception? innerException = null,
    bool clientPreventsIt = false)
    : DomainException(message, innerException)
{
    public bool ClientPreventsIt { get; } = clientPreventsIt;
}
