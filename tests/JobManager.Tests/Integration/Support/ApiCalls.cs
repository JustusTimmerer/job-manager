using System.Net;
using System.Net.Http.Json;
using System.Text;
using JobManager.Application.Contracts;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace JobManager.Tests.Integration.Support;

public static class ApiCalls
{
    public static async Task<T> ReadAsync<T>(this HttpResponseMessage response, CancellationToken cancellationToken)
    {
        T? body = await response.Content.ReadFromJsonAsync<T>(Json.Options, cancellationToken);
        return body ?? throw new InvalidOperationException($"The response had no {typeof(T).Name} body.");
    }

    public static async Task AssertProblemAsync(
        this HttpResponseMessage response,
        HttpStatusCode status,
        string detail,
        CancellationToken cancellationToken)
    {
        Assert.Equal(status, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        ProblemDetails problem = await response.ReadAsync<ProblemDetails>(cancellationToken);
        Assert.Equal(detail, problem.Detail);
    }

    public static async Task AssertInvalidFieldAsync(
        this HttpResponseMessage response,
        string field,
        CancellationToken cancellationToken)
    {
        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        HttpValidationProblemDetails problem =
            await response.ReadAsync<HttpValidationProblemDetails>(
                cancellationToken);
        Assert.Contains(field, problem.Errors.Keys);
    }

    public static async Task AssertUnreadableAsync(
        this HttpResponseMessage response,
        CancellationToken cancellationToken)
    {
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(400, (await response.ReadAsync<ProblemDetails>(cancellationToken)).Status);
    }

    public static async Task<HttpResponseMessage> SendJsonAsync(
        this HttpClient client,
        HttpMethod method,
        string url,
        string json,
        CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(method, url)
        {
            Content = new StringContent(
                json,
                Encoding.UTF8,
                "application/json"),
        };
        return await client.SendAsync(request, cancellationToken);
    }

    public static async Task<ApplicationDetailsResponse> CreateApplicationAsync(
        this HttpClient client,
        object application,
        CancellationToken cancellationToken)
    {
        using HttpResponseMessage response = await client.PostAsJsonAsync(
            "/api/applications",
            application,
            Json.Options,
            cancellationToken);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return await response.ReadAsync<ApplicationDetailsResponse>(cancellationToken);
    }

    public static Task<ApplicationDetailsResponse> CreateApplicationAsync(
        this HttpClient client,
        string company,
        CancellationToken cancellationToken) =>
        client.CreateApplicationAsync(
            new { company, title = "Senior .NET Developer" },
            cancellationToken);

    public static async Task<ActivityResponse> CreateActivityAsync(
        this HttpClient client,
        long applicationId,
        object activity,
        CancellationToken cancellationToken)
    {
        using HttpResponseMessage response = await client.PostAsJsonAsync(
            $"/api/applications/{applicationId}/activities",
            activity,
            Json.Options,
            cancellationToken);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return await response.ReadAsync<ActivityResponse>(cancellationToken);
    }

    public static async Task<HttpResponseMessage> ImportMailAsync(
        this HttpClient client,
        string mail,
        CancellationToken cancellationToken,
        long? applicationId = null,
        string fileName = "Mail.eml",
        IReadOnlyDictionary<string, string>? headers = null)
    {
        string url = applicationId is null ? "/api/mail-imports" : $"/api/mail-imports?applicationId={applicationId}";
        using var request = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = new ByteArrayContent(Encoding.UTF8.GetBytes(mail)),
        };
        request.Content.Headers.ContentType = new("application/octet-stream");
        request.Headers.Add("X-File-Name", Uri.EscapeDataString(fileName));
        foreach ((string name, string value) in headers ?? new Dictionary<string, string>())
        {
            request.Headers.Add(name, value);
        }

        return await client.SendAsync(request, cancellationToken);
    }

    public static async Task<Guid> SendPendingMailAsync(
        this HttpClient client,
        string mail,
        CancellationToken cancellationToken)
    {
        using HttpResponseMessage response = await client.ImportMailAsync(mail, cancellationToken);
        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        return (await response.ReadAsync<PendingMailCreatedResponse>(cancellationToken)).Id;
    }
}
