using JobManager.Application.Commands;
using JobManager.Application.Contracts;
using JobManager.Application.Queries;
using JobManager.Application.Validation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;

namespace JobManager.Application.Endpoints;

public static class DesktopEndpoints
{
    public static void MapDesktopEndpoints(this RouteGroupBuilder api)
    {
        api.MapPost("/window/show", async (
            [FromServices] ShowWindowHandler handler,
            CancellationToken cancellationToken) =>
        {
            await handler.HandleAsync(cancellationToken);
            return Results.NoContent();
        });

        api.MapGet("/info", ([FromServices] InfoQuery query) => query.Execute());

        // The desktop window cannot open new windows, so the server opens links
        // for the UI.
        api.MapPost("/open-external", async (
            OpenExternalRequest request,
            [FromServices] OpenLinkHandler handler,
            CancellationToken cancellationToken) =>
        {
            await handler.HandleAsync(request.ToLink(), cancellationToken);
            return Results.NoContent();
        }).ValidateRequest<OpenExternalRequest>();
    }
}
