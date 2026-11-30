using Microsoft.AspNetCore.Http;

namespace JobManager.Application.Validation;

internal sealed class RequestValidationFilter<TRequest>(IRequestValidator<TRequest> validator) : IEndpointFilter
{
    public ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        TRequest request = context.Arguments.OfType<TRequest>().Single();
        IReadOnlyDictionary<string, string[]> errors = validator.Validate(request);
        return errors.Count == 0
            ? next(context)
            : throw new InvalidRequestException(
                errors,
                validator.ClientPreventsRefusals);
    }
}
