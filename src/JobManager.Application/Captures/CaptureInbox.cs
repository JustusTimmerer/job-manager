using System.Collections.Concurrent;
using System.Net.ServerSentEvents;
using System.Runtime.CompilerServices;
using System.Threading.Channels;
using JobManager.Application.Contracts;
using JobManager.Domain.Mail;

namespace JobManager.Application.Captures;

public sealed class CaptureInbox
{
    private readonly ConcurrentQueue<JobCapture> _jobs = new();
    private readonly ConcurrentQueue<Guid> _untakenMailIds = new();
    private readonly ConcurrentDictionary<Guid, PendingMail> _mails = new();
    private readonly ConcurrentDictionary<Guid, PendingMail> _claimedMails = new();
    private readonly ConcurrentDictionary<Guid, Channel<SseItem<string>>>
        _listeners = new();
    private long _arrivals;

    public void Add(JobCapture capture)
    {
        _jobs.Enqueue(capture);
        Notify(new SseItem<string>("pending", "capture"));
    }

    public JobCapture? Take() => _jobs.TryDequeue(out JobCapture? capture) ? capture : null;

    public PendingMail AddMail(
        ParsedMail mail,
        string direction,
        IReadOnlySet<string> ownAddresses)
    {
        var pending = new PendingMail(
            Guid.NewGuid(),
            mail,
            direction,
            ownAddresses,
            Interlocked.Increment(ref _arrivals));
        _mails[pending.Id] = pending;
        _untakenMailIds.Enqueue(pending.Id);
        Notify(new SseItem<string>("pending", "mail"));
        return pending;
    }

    // A taken mail stays available by its id until the user attaches or
    // discards it.
    public PendingMail? TakeMail()
    {
        while (_untakenMailIds.TryDequeue(out Guid id))
        {
            if (_mails.TryGetValue(id, out PendingMail? pending))
            {
                return pending;
            }
        }

        return null;
    }

    public PendingMail? GetMail(Guid id) => _mails.TryGetValue(id, out PendingMail? pending) ? pending : null;

    public IReadOnlyList<PendingMail> PendingMails() =>
        [
            .. _mails.Values
                .OrderBy(pending => pending.Mail.Date)
                .ThenBy(pending => pending.Arrival),
        ];

    public bool RemoveMail(Guid id) => _mails.TryRemove(id, out _);

    // Only one caller can take a pending mail out of the list, so it is
    // attached at most once.
    public PendingMail? ClaimMail(Guid id) =>
        _mails.TryRemove(id, out PendingMail? pending)
            && _claimedMails.TryAdd(id, pending)
                ? pending
                : null;

    public bool IsClaimed(Guid id) => _claimedMails.ContainsKey(id);

    public void CompleteMail(Guid id) => _claimedMails.TryRemove(id, out _);

    public void ReleaseMail(Guid id)
    {
        if (_claimedMails.TryRemove(id, out PendingMail? pending))
        {
            _mails[id] = pending;
        }
    }

    // A UI that read another generation shows rows of a replaced database.
    public static SseItem<string> DatabaseEvent(string generation) =>
        new(generation, "database");

    public void AnnounceDatabase(string generation) =>
        Notify(DatabaseEvent(generation));

    // The listener exists from this call on, so an event that arrives before
    // the caller reads the stream waits in it.
    public IAsyncEnumerable<SseItem<string>> Listen(CancellationToken cancellationToken)
    {
        var id = Guid.NewGuid();
        var channel = Channel.CreateUnbounded<SseItem<string>>();
        _listeners[id] = channel;
        cancellationToken.Register(() => _listeners.TryRemove(id, out _));
        return ReadAsync(id, channel, cancellationToken);
    }

    // A client that leaves and an app that stops end the stream. Both are
    // expected, so the end of listening completes the channel instead of
    // throwing.
    private async IAsyncEnumerable<SseItem<string>> ReadAsync(
        Guid id,
        Channel<SseItem<string>> channel,
        [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        using CancellationTokenRegistration end = cancellationToken.Register(
            () => channel.Writer.TryComplete());
        try
        {
            await foreach (SseItem<string> item in
                channel.Reader.ReadAllAsync(CancellationToken.None))
            {
                yield return item;
            }
        }
        finally
        {
            _listeners.TryRemove(id, out _);
        }
    }

    private void Notify(SseItem<string> item)
    {
        foreach (Channel<SseItem<string>> listener in _listeners.Values)
        {
            listener.Writer.TryWrite(item);
        }
    }
}
