using System.Collections.Concurrent;
using JobManager.Application.Desktop;

namespace JobManager.Tests.Integration.Support.Doubles;

public sealed class RecordingWindow : IDesktopWindow
{
    private int _bringToFrontCalls;

    public int BringToFrontCalls => _bringToFrontCalls;

    public ConcurrentQueue<string> ChangedSettings { get; } = new();

    public Exception? Failure { get; set; }

    public bool? SystemDark { get; set; }

    public void BringToFront()
    {
        Interlocked.Increment(ref _bringToFrontCalls);
        ThrowFailure();
    }

    public void SettingChanged(string key)
    {
        ChangedSettings.Enqueue(key);
        ThrowFailure();
    }

    private void ThrowFailure()
    {
        if (Failure is not null)
        {
            throw Failure;
        }
    }
}
