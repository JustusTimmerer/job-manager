using System.Diagnostics;
using System.Text;

namespace TestHarness.Doubles;

internal sealed class RecordingTraceListener : TraceListener
{
    private readonly StringBuilder _records = new();

    public string Records => _records.ToString();

    public override void Write(string? message) => _records.Append(message);

    public override void WriteLine(string? message) =>
        _records.AppendLine(message);
}
