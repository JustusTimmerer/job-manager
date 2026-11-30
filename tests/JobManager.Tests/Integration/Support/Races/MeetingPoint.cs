namespace JobManager.Tests.Integration.Support.Races;

// Holds every caller until the expected number of callers has arrived.
public sealed class MeetingPoint(int callers)
{
    private readonly TaskCompletionSource _complete = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private int _arrived;

    public Task ArriveAsync()
    {
        if (Interlocked.Increment(ref _arrived) == callers)
        {
            _complete.TrySetResult();
        }

        return _complete.Task;
    }
}
