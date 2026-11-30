namespace JobManager.Tests.Integration.Support.Races;

// Holds the first caller until the test opens the gate. Every later caller
// passes at once.
public sealed class FirstCallerGate
{
    private readonly TaskCompletionSource _reached = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private readonly TaskCompletionSource _opened = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private int _callers;

    public Task Reached => _reached.Task;

    public void Open() => _opened.TrySetResult();

    public Task PassAsync()
    {
        if (Interlocked.Increment(ref _callers) != 1)
        {
            return Task.CompletedTask;
        }

        _reached.TrySetResult();
        return _opened.Task;
    }
}
