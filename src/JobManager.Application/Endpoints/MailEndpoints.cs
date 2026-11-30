using JobManager.Application.Captures;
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

public static class MailEndpoints
{
    private const long MaxMailSize = 100 * 1024 * 1024;

    public static void MapMailEndpoints(this RouteGroupBuilder api)
    {
        api.MapPost("/mail-imports", async (
            [AsParameters] MailImportRequest request,
            [FromServices] ImportMailToApplicationHandler toApplication,
            [FromServices] ImportPendingMailHandler toInbox,
            CancellationToken cancellationToken) =>
        {
            if (request.ApplicationId is { } applicationId)
            {
                Activity activity = await toApplication.HandleAsync(applicationId, request, cancellationToken);
                return Results.Created($"/api/activities/{activity.Id}", ActivityResponse.From(activity));
            }

            PendingMail pending = await toInbox.HandleAsync(request, cancellationToken);
            return Results.Accepted(value: PendingMailCreatedResponse.From(pending));
        })
            .ValidateRequest<MailImportRequest>()
            .WithMetadata(new RequestSizeLimitAttribute(MaxMailSize));

        api.MapPost("/mail-captures/take", async (
            [FromServices] TakeMailHandler handler,
            CancellationToken cancellationToken) =>
            await handler.HandleAsync(cancellationToken) is { } pending
                ? Results.Ok(pending)
                : Results.NoContent());

        api.MapGet("/mail-captures", ([FromServices] PendingMailListQuery query) => query.Execute());

        api.MapGet("/mail-captures/{id:guid}", (
            Guid id,
            [FromServices] PendingMailQuery query,
            CancellationToken cancellationToken) =>
            query.ExecuteAsync(id, cancellationToken));

        api.MapPost("/mail-captures/{id:guid}/attach", async (
            Guid id,
            AttachMailRequest request,
            [FromServices] AttachMailHandler handler,
            CancellationToken cancellationToken) =>
            AttachedMailResponse.From(
                await handler.HandleAsync(id, request, cancellationToken)))
            .ValidateRequest<AttachMailRequest>();

        api.MapDelete("/mail-captures/{id:guid}", async (
            Guid id,
            [FromServices] DiscardMailHandler handler,
            CancellationToken cancellationToken) =>
        {
            await handler.HandleAsync(id, cancellationToken);
            return Results.NoContent();
        });
    }
}
