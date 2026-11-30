using System.Net;
using System.Net.Http.Json;
using JobManager.Application.Contracts;
using JobManager.Tests.Integration.Support;
using Microsoft.AspNetCore.Hosting;

namespace JobManager.Tests.Integration;

public sealed class ApiPipelineTests
{
    private const string ChromeExtensionOrigin = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";

    private const string MozExtensionOrigin = "moz-extension://3f2b8c1e-5d4a-4e6f-9b7c-1a2d3e4f5a6b";

    private const string ForeignOriginRefusal =
        "Job Manager does not accept this request from a website or an extension.";

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task StaticFiles_IndexPage_IsRevalidatedOnEveryLoad()
    {
        await using JobManagerFactory factory = WithWebRoot(new JobManagerFactory());
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await client.GetAsync("/", Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(
            "<!doctype html><title>Job Manager</title>",
            await response.Content.ReadAsStringAsync(Cancellation));
        Assert.Equal("no-cache", response.Headers.CacheControl?.ToString());
    }

    [Fact]
    public async Task StaticFiles_HashedAsset_IsCachedForAYear()
    {
        await using JobManagerFactory factory = WithWebRoot(new JobManagerFactory());
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await client.GetAsync("/assets/index-1a2b3c.js", Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("public, max-age=31536000, immutable", response.Headers.CacheControl?.ToString());
    }

    [Theory]
    [InlineData("https://evil.example")]
    [InlineData("http://127.0.0.1:47812")]
    [InlineData("http://localhost:5173")]
    [InlineData("null")]
    public async Task Request_ForeignOrigin_IsForbidden(string origin)
    {
        await using var factory = new JobManagerFactory();

        using HttpResponseMessage response = await SendWithOriginAsync(factory, origin);

        await response.AssertProblemAsync(HttpStatusCode.Forbidden, ForeignOriginRefusal, Cancellation);
    }

    [Theory]
    [InlineData("http://127.0.0.1:" + JobManagerFactory.Port)]
    [InlineData("http://localhost:" + JobManagerFactory.Port)]
    public async Task Request_UIOrigin_IsAllowed(string origin)
    {
        await using var factory = new JobManagerFactory();

        using HttpResponseMessage response = await SendWithOriginAsync(factory, origin);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Theory]
    [InlineData(ChromeExtensionOrigin)]
    [InlineData(MozExtensionOrigin)]
    public async Task SendCapture_ExtensionOrigin_WaitsForTheUser(string origin)
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/captures")
        {
            Content = JsonContent.Create(
                new JobCapture
                {
                    Company = "Contoso GmbH",
                    Title = "Senior .NET Developer",
                }),
        };
        request.Headers.Add("Origin", origin);

        using HttpResponseMessage response = await client.SendAsync(request, Cancellation);

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        using HttpResponseMessage taken = await client.PostAsync("/api/captures/take", null, Cancellation);
        JobCapture capture = await taken.ReadAsync<JobCapture>(Cancellation);
        Assert.Equal(("Contoso GmbH", "Senior .NET Developer"), (capture.Company, capture.Title));
    }

    [Fact]
    public async Task SendMail_MozExtensionOrigin_WaitsForTheUser()
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await client.ImportMailAsync(
            MailFiles.Eml("thunderbird@contoso-gmbh.example"),
            Cancellation,
            fileName: "Termin bestätigt.eml",
            headers: new Dictionary<string, string>
            {
                ["Origin"] = MozExtensionOrigin,
                ["X-Mail-Direction"] = "incoming",
                ["X-Own-Addresses"] = "alex@example.com",
            });

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        Guid id = (await response.ReadAsync<PendingMailCreatedResponse>(Cancellation)).Id;
        using HttpResponseMessage pending = await client.GetAsync("/api/mail-captures", Cancellation);
        PendingMailSummaryResponse mail = Assert.Single(
            await pending.ReadAsync<PendingMailSummaryResponse[]>(Cancellation));
        Assert.Equal((id, "Termin bestätigt"), (mail.Id, mail.Subject));
    }

    [Theory]
    [InlineData(ChromeExtensionOrigin)]
    [InlineData(MozExtensionOrigin)]
    public async Task SendMailToApplication_ExtensionOrigin_IsForbiddenAndStoresNothing(string origin)
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();
        long applicationId = (await client.CreateApplicationAsync("Contoso GmbH", Cancellation)).Application.Id;

        using HttpResponseMessage response = await client.ImportMailAsync(
            MailFiles.Eml("direct@contoso-gmbh.example"),
            Cancellation,
            applicationId,
            headers: new Dictionary<string, string> { ["Origin"] = origin });

        await response.AssertProblemAsync(HttpStatusCode.Forbidden, ForeignOriginRefusal, Cancellation);
        using HttpResponseMessage activities = await client.GetAsync(
            $"/api/applications/{applicationId}/activities",
            Cancellation);
        Assert.Empty(await activities.ReadAsync<ActivityResponse[]>(Cancellation));
    }

    [Fact]
    public async Task SendMail_MozExtensionOriginWithOwnAddressesThenDiscard_StoresNoAddress()
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();
        long applicationId = (await client.CreateApplicationAsync("Contoso GmbH", Cancellation)).Application.Id;
        using HttpResponseMessage sent = await client.ImportMailAsync(
            MailFiles.Eml("reported@contoso-gmbh.example"),
            Cancellation,
            headers: new Dictionary<string, string>
            {
                ["Origin"] = MozExtensionOrigin,
                ["X-Own-Addresses"] = "anna.schmidt@contoso-gmbh.example",
            });
        Guid id = (await sent.ReadAsync<PendingMailCreatedResponse>(Cancellation)).Id;

        using HttpResponseMessage discarded = await client.DeleteAsync($"/api/mail-captures/{id}", Cancellation);

        Assert.Equal(HttpStatusCode.NoContent, discarded.StatusCode);
        using HttpResponseMessage settings = await client.GetAsync("/api/settings", Cancellation);
        Assert.Equal("{}", await settings.Content.ReadAsStringAsync(Cancellation));
        using HttpResponseMessage later = await client.ImportMailAsync(
            MailFiles.Eml("later@contoso-gmbh.example"),
            Cancellation,
            applicationId);
        Assert.Equal("incoming", (await later.ReadAsync<ActivityResponse>(Cancellation)).Direction);
    }

    [Fact]
    public async Task SendMail_ChromeExtensionOrigin_IsForbiddenAndKeepsNoPendingMail()
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await client.ImportMailAsync(
            MailFiles.Eml("chrome@contoso-gmbh.example"),
            Cancellation,
            headers: new Dictionary<string, string> { ["Origin"] = ChromeExtensionOrigin });

        await response.AssertProblemAsync(HttpStatusCode.Forbidden, ForeignOriginRefusal, Cancellation);
        using HttpResponseMessage pending = await client.GetAsync("/api/mail-captures", Cancellation);
        Assert.Empty(await pending.ReadAsync<PendingMailSummaryResponse[]>(Cancellation));
    }

    [Theory]
    [InlineData(ChromeExtensionOrigin, "GET", "/api/info")]
    [InlineData(ChromeExtensionOrigin, "GET", "/api/applications")]
    [InlineData(ChromeExtensionOrigin, "GET", "/api/settings")]
    [InlineData(ChromeExtensionOrigin, "PUT", "/api/captures")]
    [InlineData(ChromeExtensionOrigin, "POST", "/api/captures/take")]
    [InlineData(ChromeExtensionOrigin, "POST", "/api/open-external")]
    [InlineData(ChromeExtensionOrigin, "GET", "/api/outlook-addin")]
    [InlineData(ChromeExtensionOrigin, "GET", "/api/mail-imports")]
    [InlineData(ChromeExtensionOrigin, "GET", "/api/mail-captures")]
    [InlineData(ChromeExtensionOrigin, "POST", "/api/mail-captures/take")]
    [InlineData(MozExtensionOrigin, "GET", "/api/info")]
    [InlineData(MozExtensionOrigin, "GET", "/api/applications")]
    [InlineData(MozExtensionOrigin, "GET", "/api/settings")]
    [InlineData(MozExtensionOrigin, "PUT", "/api/captures")]
    [InlineData(MozExtensionOrigin, "POST", "/api/captures/take")]
    [InlineData(MozExtensionOrigin, "POST", "/api/open-external")]
    [InlineData(MozExtensionOrigin, "GET", "/api/outlook-addin")]
    [InlineData(MozExtensionOrigin, "GET", "/api/mail-imports")]
    [InlineData(MozExtensionOrigin, "GET", "/api/mail-captures")]
    [InlineData(MozExtensionOrigin, "POST", "/api/mail-captures/take")]
    public async Task Request_ExtensionOriginToAnyOtherRoute_IsForbidden(string origin, string method, string path)
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();
        using var request = new HttpRequestMessage(new HttpMethod(method), path);
        request.Headers.Add("Origin", origin);

        using HttpResponseMessage response = await client.SendAsync(request, Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.Forbidden, ForeignOriginRefusal, Cancellation);
    }

    [Fact]
    public async Task Request_UIOriginAtConfiguredPort_IsAllowed()
    {
        await using JobManagerFactory factory = new JobManagerFactory().WithSetting("JOBMANAGER_PORT", "47899");

        using HttpResponseMessage response = await SendWithOriginAsync(factory, "http://127.0.0.1:47899");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Request_DevelopmentUIOrigin_IsAllowedWhenConfigured()
    {
        await using JobManagerFactory factory = new JobManagerFactory()
            .WithSetting("JOBMANAGER_UI_URL", "http://localhost:5173/");

        using HttpResponseMessage response = await SendWithOriginAsync(factory, "http://localhost:5173");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Theory]
    [InlineData("evil.example")]
    [InlineData("192.168.1.20:47811")]
    public async Task Request_ForeignHost_IsRefused(string host)
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/info");
        request.Headers.Host = host;

        using HttpResponseMessage response = await client.SendAsync(request, Cancellation);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData("127.0.0.1:47811")]
    [InlineData("localhost:47811")]
    public async Task Request_LoopbackHost_IsAllowed(string host)
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/info");
        request.Headers.Host = host;

        using HttpResponseMessage response = await client.SendAsync(request, Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private static JobManagerFactory WithWebRoot(JobManagerFactory factory)
    {
        string webRoot = Path.Combine(factory.DataDirectory, "wwwroot");
        Directory.CreateDirectory(Path.Combine(webRoot, "assets"));
        File.WriteAllText(Path.Combine(webRoot, "index.html"), "<!doctype html><title>Job Manager</title>");
        File.WriteAllText(Path.Combine(webRoot, "assets", "index-1a2b3c.js"), "export {};");
        return factory.WithSetting(WebHostDefaults.WebRootKey, webRoot);
    }

    private static async Task<HttpResponseMessage> SendWithOriginAsync(JobManagerFactory factory, string origin)
    {
        using HttpClient client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/info");
        request.Headers.Add("Origin", origin);
        return await client.SendAsync(request, Cancellation);
    }
}
