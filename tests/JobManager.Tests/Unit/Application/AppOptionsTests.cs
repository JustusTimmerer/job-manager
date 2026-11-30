using JobManager.Application;

namespace JobManager.Tests.Unit.Application;

public sealed class AppOptionsTests
{
    [Fact]
    public void TryReadPort_Unset_ReturnsTheShippedPort()
    {
        bool valid = AppOptions.TryReadPort(null, out int port);

        Assert.True(valid);
        Assert.Equal(47811, port);
    }

    [Fact]
    public void AllowedOrigins_ShippedPort_AllowsOnlyTheUIOfTheApp()
    {
        var options = new AppOptions();

        Assert.Equal(["http://127.0.0.1:47811", "http://localhost:47811"], options.AllowedOrigins);
    }

    [Fact]
    public void WindowKey_TwoStarts_DiffersAndIsLong()
    {
        var first = new AppOptions();
        var second = new AppOptions();

        Assert.NotEqual(first.WindowKey, second.WindowKey);
        Assert.Equal(64, first.WindowKey.Length);
    }

    [Theory]
    [InlineData("")]
    [InlineData("0A1B2")]
    [InlineData("0A1B2C3")]
    [InlineData("0a1b2c")]
    public void IsWindowKey_OtherText_IsFalse(string candidate)
    {
        var options = new AppOptions { WindowKey = "0A1B2C" };

        Assert.False(options.IsWindowKey(candidate));
        Assert.True(options.IsWindowKey("0A1B2C"));
    }
}
