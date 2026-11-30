using JobManager.Application.Commands;
using JobManager.Application.Concurrency;
using JobManager.Application.Queries;
using JobManager.Application.UserBoundary;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;

namespace JobManager.Application.Endpoints;

public static class DatabaseEndpoints
{
    public static void MapDatabaseEndpoints(this RouteGroupBuilder api)
    {
        api.MapPost("/database-exports", async (
            [FromServices] DatabaseExportQuery query,
            CancellationToken cancellationToken) =>
            Results.File(
                await query.ExecuteAsync(cancellationToken),
                "application/vnd.sqlite3"))
            .RequireUI();

        // A database has no size that it must stay below.
        api.MapPost("/database-imports", async (
            HttpRequest request,
            [FromHeader(Name = DatabaseLeaseFilter.GenerationHeader)]
            string? generation,
            [FromServices] ImportDatabaseHandler handler,
            CancellationToken cancellationToken) =>
        {
            await handler.HandleAsync(
                request.Body,
                generation,
                cancellationToken);
            return Results.NoContent();
        })
            .RequireUI()
            .WithMetadata(
                new ImportsTheDatabase(),
                new DisableRequestSizeLimitAttribute());
    }
}
