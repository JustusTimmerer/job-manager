using JobManager.Domain.Desktop;

namespace JobManager.Tests.Integration.Support.Doubles;

public sealed class UnreadableExtensionCopy(string copyDirectory) : IExtensionCopy
{
    public string? CopyDirectory => copyDirectory;

    public bool IsCurrent(string sourceDirectory) =>
        throw new UnauthorizedAccessException(
            $"Access to the path '{copyDirectory}' is denied.");

    public void Replace(string sourceDirectory) =>
        throw new InvalidOperationException("An unread copy is never replaced.");
}
