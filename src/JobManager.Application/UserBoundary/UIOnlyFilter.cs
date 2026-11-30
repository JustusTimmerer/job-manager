using JobManager.Domain.UserBoundary;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Options;

namespace JobManager.Application.UserBoundary;

// The general check lets a request without Origin through, for the programs
// of the user, and an extension can set any Origin. A route that only the UI
// may call needs the origin of the UI and the key that only the window hands
// to its page.
internal sealed class UIOnlyFilter(IOptions<AppOptions> options)
    : IEndpointFilter
{
    public const string WindowKeyHeader = "X-Window-Key";

    public ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext context,
        EndpointFilterDelegate next)
    {
        HttpRequest request = context.HttpContext.Request;
        AppOptions app = options.Value;
        return app.AllowedOrigins.Contains(request.Headers.Origin.ToString())
            && app.IsWindowKey(request.Headers[WindowKeyHeader].ToString())
            ? next(context)
            : throw UserBoundaryFailures.NotTheUI();
    }
}
