using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace JobManager.Application.UserBoundary;

public static class UIOnly
{
    public static RouteHandlerBuilder RequireUI(
        this RouteHandlerBuilder endpoint) =>
        endpoint.AddEndpointFilter<RouteHandlerBuilder, UIOnlyFilter>();
}
