using System.Net;
using JobManager.Application.Concurrency;
using JobManager.Application.Endpoints;
using JobManager.Application.OriginBoundary;
using JobManager.Application.UserBoundary;
using JobManager.Domain.SeedWork;
using JobManager.Domain.UserBoundary;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Connections.Features;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace JobManager.Application;

public static class ApiPipeline
{
    public static WebApplication UseJobManagerApi(this WebApplication app)
    {
        app.UseExceptionHandler();
        app.UseStatusCodePages();
        // Before the user check, so that an add-in can also read its refusal.
        app.Use(async (context, next) =>
        {
            ExtensionAccess.LetMozExtensionReadAnswer(context);
            await next(context);
        });
        app.Use(async (context, next) =>
        {
            if (!IsOwnUser(context))
            {
                throw UserBoundaryFailures.OtherUser();
            }

            await next(context);
        });
        IReadOnlyList<string> allowedOrigins = app.Services
            .GetRequiredService<IOptions<AppOptions>>()
            .Value
            .AllowedOrigins;
        app.Use(async (context, next) =>
        {
            // Other websites must not drive this API from the user's browser.
            // The UI may call every route.
            string origin = context.Request.Headers.Origin.ToString();
            if (origin.Length == 0 || allowedOrigins.Contains(origin))
            {
                await next(context);
                return;
            }

            bool preflight = ExtensionAccess.IsPreflight(context.Request);
            bool admitted = preflight
                ? ExtensionAccess.TryAnswerPreflight(context, origin)
                : ExtensionAccess.Admits(context.Request, origin);
            if (!admitted)
            {
                throw new ForeignOriginException(
                    "Job Manager does not accept this request from a website "
                        + "or an extension.");
            }

            if (!preflight)
            {
                await next(context);
            }
        });

        app.UseDefaultFiles();
        app.UseStaticFiles(new StaticFileOptions
        {
            // index.html must be revalidated, or WebView2 keeps showing an old
            // UI after an update. Vite puts a content hash in every asset name,
            // so assets can be cached forever.
            OnPrepareResponse = context =>
                context.Context.Response.Headers.CacheControl =
                    context.File.Name == "index.html"
                        ? "no-cache"
                        : "public, max-age=31536000, immutable",
        });

        RouteGroupBuilder api = app.MapGroup("/api");
        api.AddEndpointFilter<RouteGroupBuilder, DatabaseLeaseFilter>();
        api.MapApplicationEndpoints();
        api.MapCaptureEndpoints();
        api.MapDesktopEndpoints();
        api.MapOutlookAddinEndpoints();
        api.MapSettingsEndpoints();
        api.MapActivityEndpoints();
        api.MapMailEndpoints();
        api.MapDatabaseEndpoints();
        return app;
    }

    // Only the processes of the user who runs the app get an answer. Every
    // client of the app connects from 127.0.0.1. From another address, a
    // client can borrow the port of an own connection.
    private static bool IsOwnUser(HttpContext context)
    {
        if (!IsLoopbackClient(context.Connection.RemoteIpAddress))
        {
            return false;
        }

        return OwnUserCache.IsOwnUser(
            context.Features.Get<IConnectionItemsFeature>()?.Items,
            () => context.RequestServices
                .GetRequiredService<IConnectionOwners>()
                .FindClientOwner(
                    clientAddress: IPAddress.Loopback,
                    clientPort: context.Connection.RemotePort,
                    serverPort: context.Connection.LocalPort));
    }

    private static bool IsLoopbackClient(IPAddress? address) =>
        address is not null
        && (address.IsIPv4MappedToIPv6 ? address.MapToIPv4() : address)
            .Equals(IPAddress.Loopback);
}
