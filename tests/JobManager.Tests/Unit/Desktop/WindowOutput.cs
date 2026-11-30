using System.Text.Json.Nodes;

namespace JobManager.Tests.Unit.Desktop;

// Standard output of the server. The window of the test answers a message
// only after the server has written it, as the real window does.
internal sealed class WindowOutput : StringWriter
{
    private readonly List<JsonNode> _messages = [];
    private readonly Lock _messagesLock = new();

    public Action<JsonNode>? Answer { get; set; }

    public IReadOnlyList<JsonNode> Messages
    {
        get
        {
            lock (_messagesLock)
            {
                return [.. _messages];
            }
        }
    }

    public override void WriteLine(string? value)
    {
        base.WriteLine(value);
        JsonNode message = JsonNode.Parse(value!)!;
        lock (_messagesLock)
        {
            _messages.Add(message);
        }

        Answer?.Invoke(message);
    }
}
