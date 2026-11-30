using JobManager.Domain.Desktop;

namespace JobManager.Application.Commands;

public sealed class OpenLinkHandler(IDesktopShell shell)
{
    public Task HandleAsync(Uri link, CancellationToken cancellationToken)
    {
        shell.OpenLink(link);
        return Task.CompletedTask;
    }
}
