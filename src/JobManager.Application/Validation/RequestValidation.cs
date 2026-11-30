using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace JobManager.Application.Validation;

public static class RequestValidation
{
    public static RouteHandlerBuilder ValidateRequest<TRequest>(
        this RouteHandlerBuilder endpoint) =>
        endpoint.AddEndpointFilter<
            RouteHandlerBuilder,
            RequestValidationFilter<TRequest>>();
}
