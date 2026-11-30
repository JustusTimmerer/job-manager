using JobManager.Domain.Settings;

namespace JobManager.Tests.Unit.Domain.Settings;

public sealed class SettingTests
{
    private static readonly DateTimeOffset _now = new(2026, 10, 8, 9, 0, 0, TimeSpan.FromHours(2));

    [Fact]
    public void Constructor_KeyAndValue_StoresThemWithTheTimeInUtc()
    {
        var setting = new Setting("columnWidths", """{"company":180}""", _now);

        Assert.Equal(("columnWidths", """{"company":180}"""), (setting.Key, setting.Value));
        Assert.Equal(_now, setting.UpdatedAt);
        Assert.Equal(TimeSpan.Zero, setting.UpdatedAt.Offset);
    }

    [Theory]
    [InlineData("")]
    [InlineData("column widths")]
    [InlineData("theme/dark")]
    public void Constructor_InvalidKey_Throws(string key)
    {
        Assert.Throws<ArgumentException>(() => new Setting(key, "1", _now));
    }

    [Fact]
    public void Constructor_KeyWithTrailingLineFeed_Throws()
    {
        Assert.Throws<ArgumentException>(() => new Setting("theme\n", "1", _now));
    }

    [Fact]
    public void Constructor_KeyAtMaximumLength_IsAllowed()
    {
        string key = new('k', Setting.MaxKeyLength);

        Assert.Equal(key, new Setting(key, "1", _now).Key);
    }

    [Fact]
    public void Constructor_KeyOverMaximumLength_Throws()
    {
        Assert.Throws<ArgumentException>(() => new Setting(new string('k', Setting.MaxKeyLength + 1), "1", _now));
    }

    [Fact]
    public void Constructor_ValueAtMaximumLength_IsAllowed()
    {
        string value = new('1', Setting.MaxValueLength);

        Assert.Equal(value, new Setting("size", value, _now).Value);
    }

    [Fact]
    public void Constructor_ValueOverMaximumLength_Throws()
    {
        Assert.Throws<ArgumentException>(() => new Setting("size", new string('1', Setting.MaxValueLength + 1), _now));
    }

    [Fact]
    public void Change_NewValue_StoresItAndTheTime()
    {
        var setting = new Setting("theme", "\"light\"", _now);
        DateTimeOffset later = _now.AddHours(1);

        setting.Change("\"dark\"", later);

        Assert.Equal(("\"dark\"", later), (setting.Value, setting.UpdatedAt));
    }

    [Fact]
    public void Change_ValueOverMaximumLength_Throws()
    {
        var setting = new Setting("theme", "\"light\"", _now);

        Assert.Throws<ArgumentException>(() => setting.Change(new string('1', Setting.MaxValueLength + 1), _now));
    }
}
