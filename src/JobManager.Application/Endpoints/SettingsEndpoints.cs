using JobManager.Application.Commands;
using JobManager.Application.Contracts;
using JobManager.Application.Queries;
using JobManager.Application.Validation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;

namespace JobManager.Application.Endpoints;

public static class SettingsEndpoints
{
    public static void MapSettingsEndpoints(this RouteGroupBuilder api)
    {
        api.MapGet("/settings", (
            [FromServices] SettingsQuery query,
            CancellationToken cancellationToken) =>
            query.ExecuteAsync(cancellationToken));

        api.MapPut("/settings/{key}", async (
            [AsParameters] SettingRequest request,
            [FromServices] SaveSettingHandler handler,
            CancellationToken cancellationToken) =>
        {
            await handler.HandleAsync(request.Key, request.Value.GetRawText(), cancellationToken);
            return Results.NoContent();
        }).ValidateRequest<SettingRequest>();
    }
}
