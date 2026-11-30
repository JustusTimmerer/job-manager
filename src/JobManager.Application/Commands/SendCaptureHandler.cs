using JobManager.Application.Captures;
using JobManager.Application.Contracts;
using JobManager.Application.SideWork;

namespace JobManager.Application.Commands;

public sealed class SendCaptureHandler(CaptureInbox inbox, WindowNotifications window)
{
    public Task HandleAsync(JobCapture capture, CancellationToken cancellationToken)
    {
        inbox.Add(capture);
        window.BringToFront();
        return Task.CompletedTask;
    }
}
