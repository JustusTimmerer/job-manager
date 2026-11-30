using JobManager.Application.Desktop;

namespace JobManager.Application.Commands;

public sealed class ShowWindowHandler(IDesktopWindow window)
{
    public Task HandleAsync(CancellationToken cancellationToken)
    {
        window.BringToFront();
        return Task.CompletedTask;
    }
}
