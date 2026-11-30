using System.Net;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;

namespace JobManager.Tests.Integration.Support.Doubles;

// The test server has no connection, so a request has no client address.
// Every client of the app connects from 127.0.0.1. A request that carries
// NoClientAddress in its items keeps no address.
public sealed class LoopbackClient : IStartupFilter
{
    public static readonly object NoClientAddress = new();

    public Action<IApplicationBuilder> Configure(
        Action<IApplicationBuilder> next) =>
        app =>
        {
            app.Use(async (context, nextMiddleware) =>
            {
                if (!context.Items.ContainsKey(NoClientAddress))
                {
                    context.Connection.RemoteIpAddress ??= IPAddress.Loopback;
                }

                await nextMiddleware(context);
            });
            next(app);
        };
}
