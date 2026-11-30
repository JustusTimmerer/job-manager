using System.Collections.Concurrent;

namespace JobManager.Tests.Unit.Desktop;

// Standard input of the server, fed line by line by the test. End closes it,
// as the end of the window program does.
internal sealed class WindowLines : TextReader
{
    private static readonly TimeSpan _handledWait = TimeSpan.FromSeconds(5);

    private readonly BlockingCollection<string> _lines = [];
    private int _sent;
    private int _returned;
    private int _handled;

    public void Send(string line)
    {
        Interlocked.Increment(ref _sent);
        _lines.Add(line);
    }

    // The listener reads the next line only after it has handled the last one.
    public void WaitUntilHandled()
    {
        int sent = Volatile.Read(ref _sent);
        Assert.True(
            SpinWait.SpinUntil(() => Volatile.Read(ref _handled) >= sent, _handledWait),
            "The server did not read every line of the window.");
    }

    public void End() => _lines.CompleteAdding();

    public override string? ReadLine()
    {
        Volatile.Write(ref _handled, Volatile.Read(ref _returned));
        if (!_lines.TryTake(out string? line, Timeout.Infinite))
        {
            return null;
        }

        Interlocked.Increment(ref _returned);
        return line;
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            _lines.Dispose();
        }

        base.Dispose(disposing);
    }
}
