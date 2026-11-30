using JobManager.Application.Captures;
using JobManager.Application.Contracts;

namespace JobManager.Application.Commands;

public sealed class TakeCaptureHandler(CaptureInbox inbox)
{
    public Task<JobCapture?> HandleAsync(CancellationToken cancellationToken) => Task.FromResult(inbox.Take());
}
