using JobManager.Domain.Applications;

namespace JobManager.Tests.Unit.Domain.Applications;

public sealed class JobAdTests
{
    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public void Company_Blank_Throws(string company)
    {
        Assert.Throws<ArgumentException>(() => new JobAd { Company = company, Title = "Developer" });
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public void Title_Blank_Throws(string title)
    {
        Assert.Throws<ArgumentException>(() => new JobAd { Company = "Contoso GmbH", Title = title });
    }

    [Fact]
    public void Company_Null_Throws()
    {
        Assert.Throws<ArgumentNullException>(() => new JobAd { Company = null!, Title = "Developer" });
    }

    [Fact]
    public void Equals_SameValues_IsEqual()
    {
        var first = new JobAd { Company = "Contoso GmbH", Title = "Developer", Location = "Hamburg" };
        var second = new JobAd { Company = "Contoso GmbH", Title = "Developer", Location = "Hamburg" };

        Assert.Equal(first, second);
        Assert.NotEqual(first, second with { Location = "Berlin" });
    }
}
