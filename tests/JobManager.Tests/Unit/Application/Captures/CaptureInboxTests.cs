using System.Net.ServerSentEvents;
using JobManager.Application.Captures;
using JobManager.Application.Contracts;

namespace JobManager.Tests.Unit.Application.Captures;

public sealed class CaptureInboxTests
{
    private static readonly TimeSpan _eventWait = TimeSpan.FromSeconds(5);

    [Fact]
    public async Task Listen_EventBeforeTheFirstRead_DeliversTheEvent()
    {
        var inbox = new CaptureInbox();
        using var listening = CancellationTokenSource.CreateLinkedTokenSource(
            TestContext.Current.CancellationToken);
        IAsyncEnumerable<SseItem<string>> stream = inbox.Listen(listening.Token);
        inbox.Add(new JobCapture { Company = "Contoso GmbH" });

        IAsyncEnumerator<SseItem<string>> events =
            stream.GetAsyncEnumerator(listening.Token);
        try
        {
            bool arrived = await events
                .MoveNextAsync()
                .AsTask()
                .WaitAsync(_eventWait, TestContext.Current.CancellationToken);

            Assert.True(arrived);
            Assert.Equal("capture", events.Current.EventType);
        }
        finally
        {
            await listening.CancelAsync();
        }
    }

    [Fact]
    public async Task Listen_CancelledWhileWaiting_EndsTheStream()
    {
        var inbox = new CaptureInbox();
        using var listening = CancellationTokenSource.CreateLinkedTokenSource(
            TestContext.Current.CancellationToken);
        await using IAsyncEnumerator<SseItem<string>> events = inbox
            .Listen(listening.Token)
            .GetAsyncEnumerator(listening.Token);
        Task<bool> waiting = events.MoveNextAsync().AsTask();

        await listening.CancelAsync();

        Assert.False(await waiting.WaitAsync(
            _eventWait,
            TestContext.Current.CancellationToken));
    }

    [Fact]
    public async Task Listen_CancelledBeforeTheFirstRead_EndsTheStream()
    {
        var inbox = new CaptureInbox();
        using var listening = CancellationTokenSource.CreateLinkedTokenSource(
            TestContext.Current.CancellationToken);
        IAsyncEnumerable<SseItem<string>> stream = inbox.Listen(listening.Token);
        await listening.CancelAsync();

        await using IAsyncEnumerator<SseItem<string>> events =
            stream.GetAsyncEnumerator(listening.Token);

        Assert.False(await events
            .MoveNextAsync()
            .AsTask()
            .WaitAsync(_eventWait, TestContext.Current.CancellationToken));
    }
}
