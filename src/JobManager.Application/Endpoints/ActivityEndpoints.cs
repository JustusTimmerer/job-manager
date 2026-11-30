using JobManager.Application.Commands;
using JobManager.Application.Contracts;
using JobManager.Application.Queries;
using JobManager.Application.Validation;
using JobManager.Domain.Activities;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;

namespace JobManager.Application.Endpoints;

public static class ActivityEndpoints
{
    public static void MapActivityEndpoints(this RouteGroupBuilder api)
    {
        api.MapGet("/applications/{id:long}/activities", (
            long id,
            [FromServices] ActivityListQuery query,
            CancellationToken cancellationToken) =>
            query.ExecuteAsync(id, cancellationToken));

        api.MapPost("/applications/{id:long}/activities", async (
            long id,
            CreateActivityRequest request,
            [FromServices] CreateActivityHandler handler,
            CancellationToken cancellationToken) =>
        {
            Activity activity = await handler.HandleAsync(
                id,
                request.ToDetails(),
                request.Done ?? false,
                cancellationToken);
            return Results.Created($"/api/activities/{activity.Id}", ActivityResponse.From(activity));
        }).ValidateRequest<CreateActivityRequest>();

        api.MapGet("/activities/{id:long}", (
            long id,
            [FromServices] ActivityQuery query,
            CancellationToken cancellationToken) =>
            query.ExecuteAsync(id, cancellationToken));

        api.MapGet("/activities/{id:long}/html", (
            long id,
            [FromServices] ActivityHtmlQuery query,
            CancellationToken cancellationToken) =>
            query.ExecuteAsync(id, cancellationToken));

        api.MapPut("/activities/{id:long}", async (
            long id,
            UpdateActivityRequest request,
            [FromServices] UpdateActivityHandler handler,
            CancellationToken cancellationToken) =>
            ActivityResponse.From(await handler.HandleAsync(
                id,
                request.ApplicationId,
                request.ToDetails(),
                request.Done,
                cancellationToken)))
            .ValidateRequest<UpdateActivityRequest>();

        api.MapPut("/activities/{id:long}/done", async (
            long id,
            DoneRequest request,
            [FromServices] SetActivityDoneHandler handler,
            CancellationToken cancellationToken) =>
            ActivityResponse.From(
                await handler.HandleAsync(
                    id,
                    request.Done,
                    cancellationToken)));

        api.MapDelete("/activities/{id:long}", async (
            long id,
            [FromServices] DeleteActivityHandler handler,
            CancellationToken cancellationToken) =>
        {
            await handler.HandleAsync(id, cancellationToken);
            return Results.NoContent();
        });

        api.MapGet("/calendar", (
            DateTimeOffset from,
            DateTimeOffset to,
            [FromServices] CalendarQuery query,
            CancellationToken cancellationToken) =>
            query.ExecuteAsync(from, to, cancellationToken));

        api.MapGet("/agenda", (
            DateTimeOffset from,
            [FromServices] AgendaQuery query,
            CancellationToken cancellationToken) =>
            query.ExecuteAsync(from, cancellationToken));

        api.MapGet("/activity-files/{id:long}", async (
            long id,
            [FromServices] ActivityFileQuery query,
            CancellationToken cancellationToken) =>
        {
            StoredFile file = await query.ExecuteAsync(id, cancellationToken);
            return Results.File(file.Data, file.ContentType, file.FileName);
        });

        api.MapPost("/activity-files/{id:long}/open", async (
            long id,
            [FromServices] OpenMailFileHandler handler,
            CancellationToken cancellationToken) =>
        {
            await handler.HandleAsync(id, cancellationToken);
            return Results.NoContent();
        });
    }
}
