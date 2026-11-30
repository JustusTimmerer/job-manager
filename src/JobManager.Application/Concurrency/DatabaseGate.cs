using JobManager.Domain.Database;

namespace JobManager.Application.Concurrency;

// Each request holds a shared lease for its whole run, and an import holds the
// lease alone. So a request reads and writes one database from start to end.
// An import that waits keeps new requests out, so a steady flow of requests
// cannot hold it back.
public sealed class DatabaseGate
{
    private static readonly TimeSpan _shippedImportWait =
        TimeSpan.FromSeconds(30);

    private readonly Lock _state = new();
    private readonly Queue<TaskCompletionSource<IDisposable>> _waitingImports =
        new();

    private readonly List<TaskCompletionSource<IDisposable>> _waitingRequests =
        [];

    private readonly TimeSpan _importWait;
    private int _requests;
    private bool _importing;

    public DatabaseGate()
        : this(_shippedImportWait)
    {
    }

    internal DatabaseGate(TimeSpan importWait) => _importWait = importWait;

    // A new one after every import, so a client can tell which database it
    // read.
    public string Generation { get; private set; } = NewGeneration();

    public Task<IDisposable> ShareAsync(CancellationToken cancellationToken)
    {
        lock (_state)
        {
            if (!_importing && _waitingImports.Count == 0)
            {
                _requests++;
                return Task.FromResult<IDisposable>(new Lease(EndRequest));
            }

            return Wait(_waitingRequests.Add, cancellationToken);
        }
    }

    // Throws DatabaseBusyException when the requests that run do not end in
    // time.
    public async Task<IDisposable> TakeAsync(
        CancellationToken cancellationToken)
    {
        Task<IDisposable> turn;
        lock (_state)
        {
            if (!_importing && _requests == 0)
            {
                _importing = true;
                return new Lease(EndImport);
            }

            turn = Wait(_waitingImports.Enqueue, cancellationToken);
        }

        using var waiting =
            CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        Task first = await Task.WhenAny(
            turn,
            Task.Delay(_importWait, waiting.Token));
        await waiting.CancelAsync();
        if (first == turn)
        {
            return await turn;
        }

        AbandonImport(turn);
        cancellationToken.ThrowIfCancellationRequested();
        throw DatabaseFailures.Busy();
    }

    // Only the holder of the lease of an import calls this, once the import
    // replaced the database.
    public void Renew()
    {
        lock (_state)
        {
            Generation = NewGeneration();
        }
    }

    private Task<IDisposable> Wait(
        Action<TaskCompletionSource<IDisposable>> enqueue,
        CancellationToken cancellationToken)
    {
        var turn = new TaskCompletionSource<IDisposable>(
            TaskCreationOptions.RunContinuationsAsynchronously);
        enqueue(turn);
        cancellationToken.Register(() => Cancel(turn, cancellationToken));
        return turn.Task;
    }

    private void Cancel(
        TaskCompletionSource<IDisposable> turn,
        CancellationToken cancellationToken)
    {
        if (Withdraw(turn))
        {
            turn.TrySetCanceled(cancellationToken);
        }
    }

    // A lease granted at the same moment is handed back at once.
    private void AbandonImport(Task<IDisposable> turn)
    {
        TaskCompletionSource<IDisposable>? waiting;
        lock (_state)
        {
            waiting = _waitingImports.FirstOrDefault(
                candidate => candidate.Task == turn);
        }

        if (waiting is null || !Withdraw(waiting))
        {
            turn.ContinueWith(
                granted => granted.Result.Dispose(),
                CancellationToken.None,
                TaskContinuationOptions.OnlyOnRanToCompletion,
                TaskScheduler.Default);
        }
    }

    private bool Withdraw(TaskCompletionSource<IDisposable> turn)
    {
        lock (_state)
        {
            if (_waitingRequests.Remove(turn))
            {
                return true;
            }

            int before = _waitingImports.Count;
            var others = _waitingImports.Where(waiting => waiting != turn)
                .ToList();
            if (others.Count == before)
            {
                return false;
            }

            _waitingImports.Clear();
            foreach (TaskCompletionSource<IDisposable> waiting in others)
            {
                _waitingImports.Enqueue(waiting);
            }

            if (!_importing && _waitingImports.Count == 0)
            {
                AdmitRequests();
            }

            return true;
        }
    }

    private void EndRequest()
    {
        lock (_state)
        {
            _requests--;
            if (_requests == 0 && _waitingImports.TryDequeue(
                out TaskCompletionSource<IDisposable>? next))
            {
                _importing = true;
                next.TrySetResult(new Lease(EndImport));
            }
        }
    }

    private void EndImport()
    {
        lock (_state)
        {
            if (_waitingImports.TryDequeue(
                out TaskCompletionSource<IDisposable>? next))
            {
                next.TrySetResult(new Lease(EndImport));
                return;
            }

            _importing = false;
            AdmitRequests();
        }
    }

    private void AdmitRequests()
    {
        foreach (TaskCompletionSource<IDisposable> waiting in _waitingRequests)
        {
            _requests++;
            waiting.TrySetResult(new Lease(EndRequest));
        }

        _waitingRequests.Clear();
    }

    private static string NewGeneration() => Guid.NewGuid().ToString("N");

    private sealed class Lease(Action end) : IDisposable
    {
        private int _ended;

        public void Dispose()
        {
            if (Interlocked.Exchange(ref _ended, 1) == 0)
            {
                end();
            }
        }
    }
}
