using System.Net;
using JobManager.Tests.Integration.Support;
using Microsoft.Extensions.Logging;

namespace JobManager.Tests.Integration;

public sealed class LoggingTests : IAsyncDisposable
{
    private readonly JobManagerFactory _factory = new();

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task ListApplications_AnyRequest_LogsNoStatementOfTheStore()
    {
        HttpClient client = _factory.CreateClient();

        using HttpResponseMessage response = await client.GetAsync("/api/applications", Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.DoesNotContain(
            _factory.Logs.Entries,
            entry => entry.Category.StartsWith(
                "Microsoft.EntityFrameworkCore",
                StringComparison.Ordinal)
                && entry.Level >= LogLevel.Information);
    }
}
