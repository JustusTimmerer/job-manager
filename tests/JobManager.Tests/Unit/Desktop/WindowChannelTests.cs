using System.Text.Json.Nodes;
using JobManager.Desktop;
using Microsoft.Extensions.Logging.Abstractions;

namespace JobManager.Tests.Unit.Desktop;

public sealed class WindowChannelTests : IDisposable
{
    private static readonly TimeSpan _wait = TimeSpan.FromSeconds(5);

    private readonly WindowLines _fromWindow = new();
    private readonly WindowOutput _toWindow = new();
    private readonly List<Thread> _listeners = [];

    // A listener still reads the input, so the input ends before it is
    // disposed.
    public void Dispose()
    {
        _fromWindow.End();
        foreach (Thread listener in _listeners)
        {
            Assert.True(listener.Join(_wait), "A listener did not end.");
        }

        _fromWindow.Dispose();
        _toWindow.Dispose();
    }

    [Fact]
    public void SendReady_UrlFolderThemeAndKey_WritesOneReadyLine()
    {
        WindowChannel channel = Channel(_wait);

        channel.SendReady(
            new Uri("http://127.0.0.1:47890/"),
            "/tmp/data/WebView",
            "dark",
            "0A1B2C");

        JsonNode message = SingleMessage();
        Assert.Equal("ready", (string?)message["type"]);
        Assert.Equal("http://127.0.0.1:47890/", (string?)message["url"]);
        Assert.Equal("/tmp/data/WebView", (string?)message["webViewDirectory"]);
        Assert.Equal("dark", (string?)message["theme"]);
        Assert.Equal("0A1B2C", (string?)message["windowKey"]);
    }

    [Fact]
    public void SendReady_NoThemeSaved_WritesNullTheme()
    {
        WindowChannel channel = Channel(_wait);

        channel.SendReady(
            new Uri("http://127.0.0.1:47890/"),
            "WebView",
            null,
            "0A1B2C");

        JsonObject message = SingleMessage().AsObject();
        Assert.True(message.ContainsKey("theme"));
        Assert.Null(message["theme"]);
    }

    [Fact]
    public void SendFailed_MessageOnSeveralLines_StaysOneLine()
    {
        WindowChannel channel = Channel(_wait);

        channel.SendFailed("Job Manager could not start.\n\nThe disk is full.");

        JsonNode message = SingleMessage();
        Assert.Equal("failed", (string?)message["type"]);
        Assert.Equal(
            "Job Manager could not start.\n\nThe disk is full.",
            (string?)message["message"]);
    }

    [Fact]
    public void SendShow_Called_WritesShow()
    {
        WindowChannel channel = Channel(_wait);

        channel.SendShow();

        Assert.Equal("show", (string?)SingleMessage()["type"]);
    }

    [Theory]
    [InlineData("true", true)]
    [InlineData("false", false)]
    [InlineData("null", null)]
    public void SendTheme_WindowAnswers_KeepsItsSystemDark(
        string answer,
        bool? expected)
    {
        WindowChannel channel = ListeningChannel(_wait);
        AnswerEachTheme("true");
        channel.SendTheme("light");

        AnswerEachTheme(answer);
        channel.SendTheme("system");

        Assert.Equal(expected, channel.SystemDark);
        Assert.Equal(
            ["light", "system"],
            _toWindow.Messages.Select(message => (string?)message["theme"]));
    }

    [Fact]
    public void SendTheme_EachRequest_HasItsOwnId()
    {
        WindowChannel channel = ListeningChannel(_wait);
        AnswerEachTheme("false");

        channel.SendTheme("light");
        channel.SendTheme("dark");

        long[] ids = [.. _toWindow.Messages.Select(message => (long)message["id"]!)];
        Assert.Equal(2, ids.Distinct().Count());
    }

    [Fact]
    public void SendTheme_NoAnswer_ThrowsTimeout()
    {
        WindowChannel channel = ListeningChannel(TimeSpan.FromMilliseconds(50));

        Assert.Throws<TimeoutException>(() => channel.SendTheme("dark"));
        Assert.Equal("theme", (string?)SingleMessage()["type"]);
    }

    [Fact]
    public void SendTheme_LateAnswerAfterTheNextRequest_IsNotItsAnswer()
    {
        WindowChannel channel = ListeningChannel(TimeSpan.FromMilliseconds(300));
        Assert.Throws<TimeoutException>(() => channel.SendTheme("dark"));
        long earlier = (long)_toWindow.Messages[0]["id"]!;
        _toWindow.Answer = _ => _fromWindow.Send(Answer(earlier, "true"));

        Assert.Throws<TimeoutException>(() => channel.SendTheme("system"));
        Assert.Null(channel.SystemDark);
    }

    [Fact]
    public void SendTheme_LateAnswerThenItsOwn_TakesItsOwn()
    {
        WindowChannel channel = ListeningChannel(TimeSpan.FromMilliseconds(300));
        Assert.Throws<TimeoutException>(() => channel.SendTheme("dark"));
        long earlier = (long)_toWindow.Messages[0]["id"]!;
        _toWindow.Answer = request =>
        {
            _fromWindow.Send(Answer(earlier, "true"));
            _fromWindow.Send(Answer((long)request["id"]!, "null"));
        };

        channel.SendTheme("system");

        Assert.Null(channel.SystemDark);
    }

    [Fact]
    public void Listen_AnswerOlderThanTheLastOne_KeepsTheLastOne()
    {
        WindowChannel channel = ListeningChannel(TimeSpan.FromMilliseconds(300));
        Assert.Throws<TimeoutException>(() => channel.SendTheme("dark"));
        long earlier = (long)_toWindow.Messages[0]["id"]!;
        AnswerEachTheme("false");
        channel.SendTheme("light");

        _fromWindow.Send(Answer(earlier, "true"));
        _fromWindow.WaitUntilHandled();

        Assert.False(channel.SystemDark);
    }

    [Fact]
    public void Listen_AnswerOfTheStart_SetsSystemDark()
    {
        WindowChannel channel = ListeningChannel(_wait);

        _fromWindow.Send("{\"type\":\"systemDark\",\"id\":null,\"value\":true}");
        _fromWindow.WaitUntilHandled();

        Assert.True(channel.SystemDark);
    }

    [Fact]
    public void SystemDark_BeforeAnyAnswer_IsNull()
    {
        WindowChannel channel = ListeningChannel(_wait);

        Assert.Null(channel.SystemDark);
    }

    [Theory]
    [InlineData("not json")]
    [InlineData("")]
    [InlineData("[]")]
    [InlineData("{\"type\":\"other\",\"id\":1,\"value\":true}")]
    [InlineData("{\"type\":\"systemDark\",\"id\":1}")]
    [InlineData("{\"type\":\"systemDark\",\"id\":1,\"value\":\"yes\"}")]
    [InlineData("{\"type\":\"systemDark\",\"id\":\"1\",\"value\":true}")]
    [InlineData("{\"type\":\"systemDark\",\"id\":1.5,\"value\":true}")]
    [InlineData("{\"type\":\"systemDark\",\"value\":true}")]
    [InlineData("{\"type\":1,\"id\":1,\"value\":true}")]
    public void Listen_UnknownMessage_IsSkipped(string line)
    {
        WindowChannel channel = ListeningChannel(_wait);
        _toWindow.Answer = request =>
        {
            _fromWindow.Send(line);
            _fromWindow.Send(Answer((long)request["id"]!, "false"));
        };

        channel.SendTheme("light");

        Assert.False(channel.SystemDark);
    }

    [Fact]
    public void Listen_EndOfInput_ReportsTheEndOfTheWindow()
    {
        WindowChannel channel = Channel(_wait);
        using var ended = new ManualResetEventSlim();
        Thread listener = channel.Listen(NullLogger.Instance, ended.Set);
        _listeners.Add(listener);

        _fromWindow.End();

        Assert.True(ended.Wait(_wait, TestContext.Current.CancellationToken));
        Assert.True(listener.Join(_wait));
    }

    private WindowChannel Channel(TimeSpan answerWait) =>
        new(_fromWindow, _toWindow, answerWait);

    private WindowChannel ListeningChannel(TimeSpan answerWait)
    {
        WindowChannel channel = Channel(answerWait);
        _listeners.Add(channel.Listen(NullLogger.Instance, () => { }));
        return channel;
    }

    private static string Answer(long id, string systemDark) =>
        $"{{\"type\":\"systemDark\",\"id\":{id},\"value\":{systemDark}}}";

    private void AnswerEachTheme(string systemDark) =>
        _toWindow.Answer = request =>
        {
            if ((string?)request["type"] == "theme")
            {
                _fromWindow.Send(Answer((long)request["id"]!, systemDark));
            }
        };

    private JsonNode SingleMessage() => Assert.Single(_toWindow.Messages);
}
