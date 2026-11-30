using System.Net.ServerSentEvents;
using System.Runtime.CompilerServices;
using JobManager.Application.Captures;
using JobManager.Application.Commands;
using JobManager.Application.Concurrency;
using JobManager.Application.Contracts;
using JobManager.Application.Queries;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Hosting;

namespace JobManager.Application.Endpoints;

public static class CaptureEndpoints
{
    public static void MapCaptureEndpoints(this RouteGroupBuilder api)
    {
        api.MapPost("/captures", async (
            JobCapture capture,
            [FromServices] SendCaptureHandler handler,
            CancellationToken cancellationToken) =>
        {
            await handler.HandleAsync(capture, cancellationToken);
            return Results.Accepted();
        });

        api.MapPost("/captures/take", async (
            [FromServices] TakeCaptureHandler handler,
            CancellationToken cancellationToken) =>
            await handler.HandleAsync(cancellationToken) is { } capture
                ? Results.Ok(capture)
                : Results.NoContent());

        api.MapGet("/events", (
            [FromServices] CaptureEventsQuery query,
            [FromServices] DatabaseGate gate,
            [FromServices] IHostApplicationLifetime lifetime,
            HttpContext context) =>
        {
            var stop = CancellationTokenSource.CreateLinkedTokenSource(
                context.RequestAborted,
                lifetime.ApplicationStopping);
            context.Response.RegisterForDispose(stop);
            IAsyncEnumerable<SseItem<string>> events = query.Execute(stop.Token);
            return TypedResults.ServerSentEvents(
                OpenAtOnce(context.Response, gate, events, stop.Token));
        });
    }

    // A browser reports the stream as open when the headers arrive, and they
    // would otherwise wait for the first event. The first event names the
    // database, so a UI that reconnects after an import sees the change.
    private static async IAsyncEnumerable<SseItem<string>> OpenAtOnce(
        HttpResponse response,
        DatabaseGate gate,
        IAsyncEnumerable<SseItem<string>> events,
        [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        await response.Body.FlushAsync(response.HttpContext.RequestAborted);
        yield return CaptureInbox.DatabaseEvent(gate.Generation);
        await foreach (SseItem<string> item in events.WithCancellation(cancellationToken))
        {
            yield return item;
        }
    }
}
