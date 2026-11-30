using System.Net;
using JobManager.Tests.Integration.Support;
using Microsoft.Extensions.Options;

namespace JobManager.Tests.Integration;

public sealed class HostConfigurationTests
{
    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Startup_EmptyDevelopmentUIUrl_StartsWithoutDevelopmentOrigin()
    {
        await using JobManagerFactory factory = new JobManagerFactory().WithSetting("JOBMANAGER_UI_URL", string.Empty);

        using HttpResponseMessage response = await SendWithOriginAsync(factory, "http://localhost:5173");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Theory]
    [InlineData("1")]
    [InlineData("65535")]
    public async Task Startup_PortAtTheEndsOfTheRange_AllowsTheOriginsOfThatPort(string port)
    {
        await using JobManagerFactory factory = new JobManagerFactory().WithSetting("JOBMANAGER_PORT", port);

        using HttpResponseMessage response = await SendWithOriginAsync(factory, $"http://127.0.0.1:{port}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Theory]
    [InlineData("abc")]
    [InlineData("0")]
    [InlineData("65536")]
    [InlineData("-1")]
    [InlineData("47 811")]
    [InlineData("")]
    [InlineData(" ")]
    public async Task Startup_InvalidPort_RefusesToStartAndNamesTheSetting(string port)
    {
        await using JobManagerFactory factory = new JobManagerFactory().WithSetting("JOBMANAGER_PORT", port);

        OptionsValidationException error = Assert.Throws<OptionsValidationException>(() => factory.CreateClient());

        Assert.Contains("JOBMANAGER_PORT", error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Startup_PortOfTheRealApp_RefusesToStartBeforeTouchingTheDataFolder()
    {
        await using JobManagerFactory factory = new JobManagerFactory().WithSetting("JOBMANAGER_PORT", "47811");

        OptionsValidationException error = Assert.Throws<OptionsValidationException>(() => factory.CreateClient());

        Assert.Contains("JOBMANAGER_PORT", error.Message, StringComparison.Ordinal);
        Assert.False(File.Exists(factory.DatabasePath));
    }

    [Theory]
    [InlineData("localhost:5173")]
    [InlineData("not a url")]
    [InlineData("ftp://localhost:5173/")]
    public async Task Startup_InvalidDevelopmentUIUrl_RefusesToStartAndNamesTheSetting(string uiUrl)
    {
        await using JobManagerFactory factory = new JobManagerFactory().WithSetting("JOBMANAGER_UI_URL", uiUrl);

        OptionsValidationException error = Assert.Throws<OptionsValidationException>(() => factory.CreateClient());

        Assert.Contains("JOBMANAGER_UI_URL", error.Message, StringComparison.Ordinal);
    }

    private static async Task<HttpResponseMessage> SendWithOriginAsync(JobManagerFactory factory, string origin)
    {
        using HttpClient client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/info");
        request.Headers.Add("Origin", origin);
        return await client.SendAsync(request, Cancellation);
    }
}
