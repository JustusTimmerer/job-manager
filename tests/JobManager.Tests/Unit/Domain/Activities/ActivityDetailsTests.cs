using JobManager.Domain.Activities;

namespace JobManager.Tests.Unit.Domain.Activities;

public sealed class ActivityDetailsTests
{
    private static readonly DateTimeOffset _startsAt = new(2026, 10, 12, 10, 0, 0, TimeSpan.FromHours(2));

    [Theory]
    [InlineData("")]
    [InlineData("call")]
    [InlineData("Phone")]
    public void Kind_Unknown_Throws(string kind)
    {
        Assert.Throws<ArgumentException>(
            () => new ActivityDetails
            {
                Kind = kind,
                StartsAt = _startsAt,
                Title = "Call",
            });
    }

    [Theory]
    [InlineData("")]
    [InlineData("inbound")]
    public void Direction_Unknown_Throws(string direction)
    {
        Assert.Throws<ArgumentException>(() => new ActivityDetails
        {
            Kind = ActivityKinds.Phone,
            Direction = direction,
            StartsAt = _startsAt,
            Title = "Call",
        });
    }

    [Fact]
    public void Direction_Null_IsAllowed()
    {
        var details = new ActivityDetails
        {
            Kind = ActivityKinds.Note,
            Direction = null,
            StartsAt = _startsAt,
            Title = "Note",
        };

        Assert.Null(details.Direction);
    }

    [Theory]
    [InlineData("")]
    [InlineData("  ")]
    public void Title_Blank_Throws(string title)
    {
        Assert.Throws<ArgumentException>(
            () => new ActivityDetails
            {
                Kind = ActivityKinds.Phone,
                StartsAt = _startsAt,
                Title = title,
            });
    }

    [Fact]
    public void Equals_SameValues_IsEqual()
    {
        var first = new ActivityDetails { Kind = ActivityKinds.Phone, StartsAt = _startsAt, Title = "Call" };
        var second = new ActivityDetails { Kind = ActivityKinds.Phone, StartsAt = _startsAt, Title = "Call" };

        Assert.Equal(first, second);
        Assert.NotEqual(first, second with { Title = "Second call" });
    }
}
