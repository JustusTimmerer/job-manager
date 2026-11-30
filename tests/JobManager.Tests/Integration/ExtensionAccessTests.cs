using System.Net;
using System.Net.Http.Json;
using System.Text;
using JobManager.Application.Contracts;
using JobManager.Domain.Mail;
using JobManager.Domain.UserBoundary;
using JobManager.Tests.Integration.Support;
using JobManager.Tests.Integration.Support.Doubles;
using Microsoft.Extensions.DependencyInjection;

namespace JobManager.Tests.Integration;

public sealed class ExtensionAccessTests
{
    private const string ChromeExtensionOrigin = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";

    private const string MozExtensionOrigin = "moz-extension://3f2b8c1e-5d4a-4e6f-9b7c-1a2d3e4f5a6b";

    private const string MailHeaders = "content-type, x-file-name, x-mail-direction, x-own-addresses";

    private const string ForeignOriginRefusal =
        "Job Manager does not accept this request from a website or an extension.";

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Theory]
    [InlineData("/api/captures", "content-type", "content-type")]
    [InlineData("/api/mail-imports", "content-type,x-file-name,x-mail-direction,x-own-addresses", MailHeaders)]
    [InlineData("/api/mail-imports", "X-File-Name", MailHeaders)]
    [InlineData("/api/mail-imports", "", MailHeaders)]
    public async Task Preflight_MozExtensionOriginForItsRoute_IsAnswered(
        string path,
        string requestHeaders,
        string allowedHeaders)
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await PreflightAsync(
            client,
            MozExtensionOrigin,
            path,
            "POST",
            requestHeaders);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(MozExtensionOrigin, HeaderOf(response, "Access-Control-Allow-Origin"));
        Assert.Equal("POST", HeaderOf(response, "Access-Control-Allow-Methods"));
        Assert.Equal(allowedHeaders, HeaderOf(response, "Access-Control-Allow-Headers"));
        Assert.Equal(["Origin"], response.Headers.Vary);
    }

    [Theory]
    [InlineData(MozExtensionOrigin, "/api/info", "POST", "")]
    [InlineData(MozExtensionOrigin, "/api/mail-captures/take", "POST", "")]
    [InlineData(MozExtensionOrigin, "/api/mail-imports?applicationId=1", "POST", "content-type")]
    [InlineData(MozExtensionOrigin, "/api/captures", "PUT", "content-type")]
    [InlineData(MozExtensionOrigin, "/api/mail-imports", "GET", "")]
    [InlineData(MozExtensionOrigin, "/api/mail-imports", "", "")]
    [InlineData(MozExtensionOrigin, "/api/captures", "POST", "content-type,x-file-name")]
    [InlineData(MozExtensionOrigin, "/api/mail-imports", "POST", "content-type,authorization")]
    [InlineData(ChromeExtensionOrigin, "/api/captures", "POST", "content-type")]
    [InlineData(ChromeExtensionOrigin, "/api/mail-imports", "POST", "content-type")]
    [InlineData("https://evil.example", "/api/captures", "POST", "content-type")]
    [InlineData("https://evil.example", "/api/mail-imports", "POST", "content-type")]
    [InlineData("null", "/api/mail-imports", "POST", "content-type")]
    public async Task Preflight_AnyOtherOriginRouteMethodOrHeader_IsForbiddenWithoutCrossOriginHeaders(
        string origin,
        string path,
        string method,
        string requestHeaders)
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await PreflightAsync(client, origin, path, method, requestHeaders);

        await response.AssertProblemAsync(HttpStatusCode.Forbidden, ForeignOriginRefusal, Cancellation);
        Assert.Null(HeaderOf(response, "Access-Control-Allow-Origin"));
        Assert.Null(HeaderOf(response, "Access-Control-Allow-Headers"));
    }

    [Fact]
    public async Task SendCapture_MozExtensionOrigin_AnswerCanBeRead()
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await SendCaptureAsync(
            client,
            MozExtensionOrigin,
            JsonContent.Create(new JobCapture { Company = "Contoso GmbH" }));

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        AssertCanBeRead(response);
    }

    [Fact]
    public async Task SendCapture_MozExtensionOriginMalformedJson_RefusalCanBeRead()
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await SendCaptureAsync(
            client,
            MozExtensionOrigin,
            new StringContent("""{"company":""", Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        AssertCanBeRead(response);
    }

    [Fact]
    public async Task SendMail_MozExtensionOrigin_AnswerCanBeRead()
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await SendMailAsync(client, MailFiles.Eml("readable@contoso-gmbh.example"));

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        AssertCanBeRead(response);
    }

    [Fact]
    public async Task SendMail_MozExtensionOriginEmptyFile_RefusalCanBeRead()
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await SendMailAsync(client, "");

        await response.AssertInvalidFieldAsync("file", Cancellation);
        AssertCanBeRead(response);
    }

    [Fact]
    public async Task SendMail_MozExtensionOriginUnexpectedFailure_ErrorCanBeRead()
    {
        await using JobManagerFactory factory = new JobManagerFactory().WithServices(services =>
            services.AddSingleton<IMailFileReader>(
                new FailingMailFileReader(new InvalidOperationException("internal state 4b2e"))));
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await SendMailAsync(client, MailFiles.Eml("failing@contoso-gmbh.example"));

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        AssertCanBeRead(response);
    }

    [Fact]
    public async Task SendMailToApplication_MozExtensionOrigin_RefusalCanBeRead()
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();
        long applicationId = (await client.CreateApplicationAsync("Contoso GmbH", Cancellation)).Application.Id;

        using HttpResponseMessage response = await client.ImportMailAsync(
            MailFiles.Eml("to-application@contoso-gmbh.example"),
            Cancellation,
            applicationId,
            headers: new Dictionary<string, string> { ["Origin"] = MozExtensionOrigin });

        await response.AssertProblemAsync(HttpStatusCode.Forbidden, ForeignOriginRefusal, Cancellation);
        AssertCanBeRead(response);
    }

    [Fact]
    public async Task SendMail_MozExtensionOriginOfAnotherUser_RefusalCanBeRead()
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();
        factory.Owners.OwnUser = false;

        using HttpResponseMessage response = await SendMailAsync(client, MailFiles.Eml("other-user@contoso-gmbh.example"));

        await response.AssertProblemAsync(
            HttpStatusCode.Forbidden,
            UserBoundaryFailures.OtherUser().Message,
            Cancellation);
        AssertCanBeRead(response);
    }

    [Fact]
    public async Task SendCapture_MozExtensionOriginOfAnotherUser_RefusalCanBeRead()
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();
        factory.Owners.OwnUser = false;

        using HttpResponseMessage response = await SendCaptureAsync(
            client,
            MozExtensionOrigin,
            JsonContent.Create(new JobCapture { Company = "Contoso GmbH" }));

        await response.AssertProblemAsync(
            HttpStatusCode.Forbidden,
            UserBoundaryFailures.OtherUser().Message,
            Cancellation);
        AssertCanBeRead(response);
    }

    [Theory]
    [InlineData("POST", "/api/applications")]
    [InlineData("POST", "/api/mail-captures/take")]
    [InlineData("PUT", "/api/captures")]
    [InlineData("GET", "/api/mail-imports")]
    public async Task Request_MozExtensionOriginToAnyOtherRouteOrMethod_RefusalHasNoCrossOriginHeaders(
        string method,
        string path)
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();
        using var request = new HttpRequestMessage(new HttpMethod(method), path);
        request.Headers.Add("Origin", MozExtensionOrigin);

        using HttpResponseMessage response = await client.SendAsync(request, Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.Forbidden, ForeignOriginRefusal, Cancellation);
        Assert.Null(HeaderOf(response, "Access-Control-Allow-Origin"));
        Assert.Empty(response.Headers.Vary);
    }

    [Theory]
    [InlineData(ChromeExtensionOrigin)]
    [InlineData("http://127.0.0.1:" + JobManagerFactory.Port)]
    [InlineData("")]
    public async Task SendCapture_AnyOtherOrigin_AnswerHasNoCrossOriginHeaders(string origin)
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await SendCaptureAsync(
            client,
            origin,
            JsonContent.Create(new JobCapture { Company = "Contoso GmbH" }));

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        Assert.Null(HeaderOf(response, "Access-Control-Allow-Origin"));
        Assert.Empty(response.Headers.Vary);
    }

    private static void AssertCanBeRead(HttpResponseMessage response)
    {
        Assert.Equal(MozExtensionOrigin, HeaderOf(response, "Access-Control-Allow-Origin"));
        Assert.Equal(["Origin"], response.Headers.Vary);
    }

    private static string? HeaderOf(HttpResponseMessage response, string name) =>
        response.Headers.TryGetValues(name, out IEnumerable<string>? values)
            ? string.Join(", ", values)
            : null;

    private static async Task<HttpResponseMessage> PreflightAsync(
        HttpClient client,
        string origin,
        string path,
        string method,
        string requestHeaders)
    {
        using var request = new HttpRequestMessage(HttpMethod.Options, path);
        request.Headers.Add("Origin", origin);
        if (method.Length > 0)
        {
            request.Headers.Add("Access-Control-Request-Method", method);
        }

        if (requestHeaders.Length > 0)
        {
            request.Headers.Add("Access-Control-Request-Headers", requestHeaders);
        }

        return await client.SendAsync(request, Cancellation);
    }

    private static async Task<HttpResponseMessage> SendCaptureAsync(
        HttpClient client,
        string origin,
        HttpContent content)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/captures") { Content = content };
        if (origin.Length > 0)
        {
            request.Headers.Add("Origin", origin);
        }

        return await client.SendAsync(request, Cancellation);
    }

    private static Task<HttpResponseMessage> SendMailAsync(HttpClient client, string mail) =>
        client.ImportMailAsync(
            mail,
            Cancellation,
            headers: new Dictionary<string, string>
            {
                ["Origin"] = MozExtensionOrigin,
                ["X-Mail-Direction"] = "incoming",
                ["X-Own-Addresses"] = "alex@example.com",
            });
}
