using System.Text.Json.Nodes;
using JobManager.Desktop;
using Microsoft.Extensions.Logging.Abstractions;

namespace JobManager.Tests.Unit.Desktop;

public sealed class WindowRelayTests : IDisposable
{
    private readonly WindowLines _fromWindow = new();
    private readonly WindowOutput _toWindow = new();
    private readonly WindowChannel _channel;
    private readonly Thread _listener;

    public WindowRelayTests()
    {
        _channel = new WindowChannel(
            _fromWindow,
            _toWindow,
            TimeSpan.FromSeconds(5));
        _listener = _channel.Listen(NullLogger.Instance, () => { });
    }

    // The listener still reads the input, so the input ends before it is
    // disposed.
    public void Dispose()
    {
        _fromWindow.End();
        Assert.True(_listener.Join(TimeSpan.FromSeconds(5)), "The listener did not end.");
        _fromWindow.Dispose();
        _toWindow.Dispose();
    }

    [Fact]
    public void SettingChanged_Theme_SendsTheSavedTheme()
    {
        var relay = new WindowRelay();
        relay.Attach(_channel, () => "dark");
        _toWindow.Answer = request => _fromWindow.Send(
            $"{{\"type\":\"systemDark\",\"id\":{request["id"]},\"value\":true}}");

        relay.SettingChanged(WindowRelay.ThemeSettingKey);

        JsonNode message = Assert.Single(Messages());
        Assert.Equal("theme", (string?)message["type"]);
        Assert.Equal("dark", (string?)message["theme"]);
        Assert.True(relay.SystemDark);
    }

    [Fact]
    public void SettingChanged_OtherSetting_SendsNothing()
    {
        var relay = new WindowRelay();
        relay.Attach(_channel, () => "dark");

        relay.SettingChanged("ownEmailAddresses");

        Assert.Empty(Messages());
    }

    [Fact]
    public void BringToFront_Attached_SendsShow()
    {
        var relay = new WindowRelay();
        relay.Attach(_channel, () => null);

        relay.BringToFront();

        Assert.Equal("show", (string?)Assert.Single(Messages())["type"]);
    }

    [Fact]
    public void Calls_BeforeAttach_SendNothing()
    {
        var relay = new WindowRelay();

        relay.BringToFront();
        relay.SettingChanged(WindowRelay.ThemeSettingKey);

        Assert.Empty(Messages());
        Assert.Null(relay.SystemDark);
    }

    private IReadOnlyList<JsonNode> Messages() => _toWindow.Messages;
}
