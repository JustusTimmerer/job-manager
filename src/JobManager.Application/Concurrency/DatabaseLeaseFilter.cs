using JobManager.Domain.Database;
using Microsoft.AspNetCore.Http;

namespace JobManager.Application.Concurrency;

// The UI sends the generation that it read with each request. A request from
// a page that still shows a replaced database changes nothing, and its answer
// tells the page to load again.
internal sealed class DatabaseLeaseFilter(DatabaseGate gate) : IEndpointFilter
{
    public const string GenerationHeader = "X-Database-Generation";

    public async ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext context,
        EndpointFilterDelegate next)
    {
        HttpContext http = context.HttpContext;
        if (http.GetEndpoint()?.Metadata.GetMetadata<ImportsTheDatabase>()
            is not null)
        {
            return await next(context);
        }

        using IDisposable lease = await gate.ShareAsync(http.RequestAborted);
        string read = http.Request.Headers[GenerationHeader].ToString();
        if (read.Length > 0 && read != gate.Generation)
        {
            throw DatabaseFailures.Replaced();
        }

        http.Response.Headers[GenerationHeader] = gate.Generation;
        return await next(context);
    }
}
