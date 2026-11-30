using System.Net.ServerSentEvents;
using JobManager.Application.Captures;

namespace JobManager.Application.Queries;

public sealed class CaptureEventsQuery(CaptureInbox inbox)
{
    public IAsyncEnumerable<SseItem<string>> Execute(
        CancellationToken cancellationToken) =>
        inbox.Listen(cancellationToken);
}
