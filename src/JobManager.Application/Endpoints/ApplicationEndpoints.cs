using JobManager.Application.Commands;
using JobManager.Application.Contracts;
using JobManager.Application.Queries;
using JobManager.Application.Validation;
using JobManager.Domain.Applications;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;

namespace JobManager.Application.Endpoints;

public static class ApplicationEndpoints
{
    public static void MapApplicationEndpoints(this RouteGroupBuilder api)
    {
        api.MapGet("/applications", (
            [FromServices] ApplicationListQuery query,
            CancellationToken cancellationToken) =>
            query.ExecuteAsync(cancellationToken));

        api.MapGet("/applications/{id:long}", (
            long id,
            [FromServices] ApplicationDetailsQuery query,
            CancellationToken cancellationToken) =>
            query.ExecuteAsync(id, cancellationToken));

        api.MapPost("/applications", async (
            ApplicationRequest request,
            [FromServices] CreateApplicationHandler handler,
            CancellationToken cancellationToken) =>
        {
            JobApplication application = await handler.HandleAsync(
                request.ToJobAd(),
                request.Notes,
                request.Status,
                request.Stage,
                request.AppliedOnDate(),
                cancellationToken);
            return Results.Created(
                $"/api/applications/{application.Id}",
                ApplicationDetailsResponse.From(application));
        }).ValidateRequest<ApplicationRequest>();

        api.MapPut("/applications/{id:long}", async (
            long id,
            ApplicationRequest request,
            [FromServices] UpdateApplicationHandler handler,
            CancellationToken cancellationToken) =>
        {
            JobApplication application = await handler.HandleAsync(
                id,
                request.ToJobAd(),
                request.Notes,
                request.Status,
                request.Stage,
                request.AppliedOnDate(),
                cancellationToken);
            return ApplicationDetailsResponse.From(application);
        }).ValidateRequest<ApplicationRequest>();

        api.MapPut("/applications/{id:long}/status", async (
            long id,
            StatusRequest request,
            [FromServices] ChangeStatusHandler handler,
            CancellationToken cancellationToken) =>
            ApplicationDetailsResponse.From(
                await handler.HandleAsync(
                    id,
                    request.Status,
                    cancellationToken)))
            .ValidateRequest<StatusRequest>();

        api.MapPut("/applications/{id:long}/stage", async (
            long id,
            StageRequest request,
            [FromServices] ChangeStageHandler handler,
            CancellationToken cancellationToken) =>
            ApplicationDetailsResponse.From(
                await handler.HandleAsync(
                    id,
                    request.Stage,
                    cancellationToken)))
            .ValidateRequest<StageRequest>();

        api.MapDelete("/applications/{id:long}", async (
            long id,
            [FromServices] DeleteApplicationHandler handler,
            CancellationToken cancellationToken) =>
        {
            await handler.HandleAsync(id, cancellationToken);
            return Results.NoContent();
        });
    }
}
