using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Extensions.Logging;

namespace JobManager.Desktop;

// The window program reads one JSON message per line of standard output and
// answers on standard input. The page in the window cannot reach these pipes,
// so they give it no rights. The end of standard input means that the window
// program has ended, however it ended. An answer carries the id of its theme
// request, and the window sends one without an id when it starts.
internal sealed partial class WindowChannel(
    TextReader fromWindow,
    TextWriter toWindow,
    TimeSpan answerWait)
{
    private const long StartAnswerId = 0;

    private readonly Lock _writing = new();
    private readonly Lock _asking = new();
    // Monitor.Wait needs a plain object, not a Lock.
    private readonly object _answers = new();
    private long _lastRequestId = StartAnswerId;
    private long _lastAnswerId = -1;
    private bool? _systemDark;

    public bool? SystemDark
    {
        get
        {
            lock (_answers)
            {
                return _systemDark;
            }
        }
    }

    public void SendReady(
        Uri uiUrl,
        string webViewDirectory,
        string? theme,
        string windowKey) =>
        Send(new JsonObject
        {
            ["type"] = "ready",
            ["url"] = uiUrl.AbsoluteUri,
            ["webViewDirectory"] = webViewDirectory,
            ["theme"] = theme,
            ["windowKey"] = windowKey,
        });

    public void SendFailed(string message) =>
        Send(new JsonObject { ["type"] = "failed", ["message"] = message });

    public void SendShow() => Send(new JsonObject { ["type"] = "show" });

    // The window answers with the system theme that it hides from the page.
    // The caller waits for it, so a read of SystemDark after a saved theme
    // sees the new value. A late answer to an earlier request describes a
    // theme that is no longer asked for, so it is ignored.
    public void SendTheme(string? theme)
    {
        lock (_asking)
        {
            long id;
            lock (_answers)
            {
                id = ++_lastRequestId;
            }

            Send(new JsonObject { ["type"] = "theme", ["id"] = id, ["theme"] = theme });
            var waited = Stopwatch.StartNew();
            lock (_answers)
            {
                while (_lastAnswerId != id)
                {
                    TimeSpan left = answerWait - waited.Elapsed;
                    if (left <= TimeSpan.Zero || !Monitor.Wait(_answers, left))
                    {
                        throw new TimeoutException(
                            "The window did not answer the theme change within "
                                + $"{answerWait.TotalSeconds} seconds.");
                    }
                }
            }
        }
    }

    public Thread Listen(ILogger logger, Action windowEnded)
    {
        var listener = new Thread(() => ListenUntilEnd(logger, windowEnded))
        {
            IsBackground = true,
            Name = "Window channel",
        };
        listener.Start();
        return listener;
    }

    private void ListenUntilEnd(ILogger logger, Action windowEnded)
    {
        while (fromWindow.ReadLine() is { } line)
        {
            if (!TryReadSystemDark(line, out long id, out bool? systemDark))
            {
                LogUnknownMessage(logger, line);
                continue;
            }

            lock (_answers)
            {
                if (id != _lastRequestId || id == _lastAnswerId)
                {
                    continue;
                }

                _lastAnswerId = id;
                _systemDark = systemDark;
                Monitor.PulseAll(_answers);
            }
        }

        LogWindowEnded(logger);
        windowEnded();
    }

    private static bool TryReadSystemDark(
        string line,
        out long id,
        out bool? systemDark)
    {
        id = StartAnswerId;
        systemDark = null;
        JsonNode? message;
        try
        {
            message = JsonNode.Parse(line);
        }
        catch (JsonException)
        {
            return false;
        }

        if (message is not JsonObject fields
            || fields["type"]?.GetValueKind() != JsonValueKind.String
            || fields["type"]!.GetValue<string>() != "systemDark"
            || !fields.TryGetPropertyValue("id", out JsonNode? idNode)
            || !fields.TryGetPropertyValue("value", out JsonNode? value))
        {
            return false;
        }

        if (idNode is not null
            && (idNode.GetValueKind() != JsonValueKind.Number
                || !idNode.AsValue().TryGetValue(out id)
                || id <= StartAnswerId))
        {
            return false;
        }

        switch (value?.GetValueKind())
        {
            case null or JsonValueKind.Null:
                return true;
            case JsonValueKind.True or JsonValueKind.False:
                systemDark = value.GetValue<bool>();
                return true;
            default:
                return false;
        }
    }

    private void Send(JsonObject message)
    {
        lock (_writing)
        {
            toWindow.WriteLine(message.ToJsonString());
            toWindow.Flush();
        }
    }

    [LoggerMessage(
        LogLevel.Warning,
        "The window sent a message that the server does not know: {Line}")]
    private static partial void LogUnknownMessage(ILogger logger, string line);

    [LoggerMessage(
        LogLevel.Information,
        "The window program has ended, so the server stops.")]
    private static partial void LogWindowEnded(ILogger logger);
}
