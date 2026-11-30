using JobManager.Application.Contracts;
using JobManager.Application.Validation;

namespace JobManager.Tests.Unit.Application.Validation;

public sealed class OpenExternalRequestValidatorTests
{
    private readonly OpenExternalRequestValidator _validator = new();

    [Theory]
    [InlineData("https://jobs.example/contoso?id=42")]
    [InlineData("http://jobs.example/")]
    [InlineData("  https://jobs.example/a  ")]
    [InlineData("mailto:hr@contoso.example")]
    public void Validate_WebLinkOrMailAddress_FindsNoError(string url)
    {
        Assert.Empty(_validator.Validate(new OpenExternalRequest { Url = url }));
    }

    [Theory]
    [InlineData("file:///C:/Windows/System32/calc.exe")]
    [InlineData("javascript:alert(1)")]
    [InlineData("tel:+494012345")]
    [InlineData("ftp://jobs.example/")]
    [InlineData("/api/info")]
    [InlineData("jobs.example")]
    [InlineData("")]
    [InlineData("   ")]
    public void Validate_AnythingButAnAbsoluteWebLinkOrMailAddress_RefusesTheUrl(string url)
    {
        IReadOnlyDictionary<string, string[]> errors = _validator.Validate(new OpenExternalRequest { Url = url });

        Assert.Equal(["url"], errors.Keys);
    }
}
