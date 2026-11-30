using System.Net;
using System.Net.Http.Json;
using JobManager.Application.Contracts;
using JobManager.Domain.UserBoundary;
using JobManager.Tests.Integration.Support;
using JobManager.Tests.Integration.Support.Doubles;
using Microsoft.AspNetCore.Http;

namespace JobManager.Tests.Integration;

public sealed class UserBoundaryTests
{
    private const string ExtensionOrigin = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Theory]
    [InlineData("/")]
    [InlineData("/api/info")]
    [InlineData("/api/applications")]
    [InlineData("/api/outlook-addin")]
    public async Task Request_FromAProcessOfAnotherUser_IsForbiddenWithTheReason(string path)
    {
        await using var factory = new JobManagerFactory();
        factory.Owners.OwnUser = false;
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await client.GetAsync(path, Cancellation);

        await response.AssertProblemAsync(
            HttpStatusCode.Forbidden,
            UserBoundaryFailures.OtherUser().Message,
            Cancellation);
    }

    [Fact]
    public async Task SendCapture_FromTheExtensionOfAnotherUser_IsForbiddenAndNotQueued()
    {
        await using var factory = new JobManagerFactory();
        factory.Owners.OwnUser = false;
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
        request.Headers.Add("Origin", ExtensionOrigin);

        using HttpResponseMessage response = await client.SendAsync(request, Cancellation);

        await response.AssertProblemAsync(
            HttpStatusCode.Forbidden,
            UserBoundaryFailures.OtherUser().Message,
            Cancellation);
        factory.Owners.OwnUser = true;
        using HttpResponseMessage take = await client.PostAsync(
            "/api/captures/take",
            content: null,
            Cancellation);
        Assert.Equal(HttpStatusCode.NoContent, take.StatusCode);
    }

    [Fact]
    public async Task Request_OnAConnection_AsksForTheOwnerOfTheClientEnd()
    {
        await using var factory = new JobManagerFactory();

        HttpContext context = await factory.Server.SendAsync(
            request =>
            {
                request.Request.Method = HttpMethods.Get;
                request.Request.Path = "/api/info";
                request.Connection.RemotePort = 51000;
                request.Connection.LocalPort = 47990;
            },
            Cancellation);

        Assert.Equal(StatusCodes.Status200OK, context.Response.StatusCode);
        Assert.Equal(
            [new ConnectionLookup(IPAddress.Loopback, 51000, 47990)],
            factory.Owners.Lookups);
    }

    [Fact]
    public async Task Request_FromAnotherLoopbackAddress_IsForbidden()
    {
        await using var factory = new JobManagerFactory();

        HttpContext context = await SendFromAsync(
            factory,
            IPAddress.Parse("127.0.0.2"));

        Assert.Equal(
            StatusCodes.Status403Forbidden,
            context.Response.StatusCode);
    }

    [Fact]
    public async Task Request_FromTheMappedLoopbackAddress_IsAnswered()
    {
        await using var factory = new JobManagerFactory();

        HttpContext context = await SendFromAsync(
            factory,
            IPAddress.Parse("::ffff:127.0.0.1"));

        Assert.Equal(StatusCodes.Status200OK, context.Response.StatusCode);
        Assert.Equal(
            [new ConnectionLookup(IPAddress.Loopback, 51000, 47990)],
            factory.Owners.Lookups);
    }

    [Fact]
    public async Task Request_WithoutAClientAddress_IsForbidden()
    {
        await using var factory = new JobManagerFactory();

        HttpContext context = await factory.Server.SendAsync(
            request =>
            {
                request.Items[LoopbackClient.NoClientAddress] = true;
                request.Request.Method = HttpMethods.Get;
                request.Request.Path = "/api/applications";
            },
            Cancellation);

        Assert.Equal(
            StatusCodes.Status403Forbidden,
            context.Response.StatusCode);
        Assert.Empty(factory.Owners.Lookups);
    }

    [Fact]
    public async Task Request_FromAProcessOfTheOwnUser_IsAnswered()
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();

        using HttpResponseMessage response = await client.GetAsync(
            "/api/applications",
            Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private static Task<HttpContext> SendFromAsync(
        JobManagerFactory factory,
        IPAddress clientAddress) =>
        factory.Server.SendAsync(
            request =>
            {
                request.Request.Method = HttpMethods.Get;
                request.Request.Path = "/api/applications";
                request.Connection.RemoteIpAddress = clientAddress;
                request.Connection.RemotePort = 51000;
                request.Connection.LocalPort = 47990;
            },
            Cancellation);
}
