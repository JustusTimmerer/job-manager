using JobManager.Application.Validation;
using JobManager.Domain.SeedWork;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace JobManager.Application.Errors;

// The one place where a failure becomes an HTTP answer.
internal sealed partial class ApiExceptionHandler(
    IProblemDetailsService problemDetails,
    ILogger<ApiExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        ProblemDetails problem = Refusal(exception) ?? Unexpected(httpContext, exception);
        httpContext.Response.StatusCode = problem.Status ?? StatusCodes.Status500InternalServerError;
        await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            ProblemDetails = problem,
        });
        if (problem.Status != StatusCodes.Status500InternalServerError)
        {
            LogRefusal(
                ClientPreventsIt(exception)
                    ? LogLevel.Warning
                    : LogLevel.Information,
                httpContext.Request.Method,
                httpContext.Request.Path,
                problem.Status ?? 0,
                exception.GetType().Name,
                problem.Detail);
        }

        return true;
    }

    private static ProblemDetails? Refusal(Exception exception) => exception switch
    {
        BadHttpRequestException unreadable => new ProblemDetails
        {
            Status = unreadable.StatusCode,
            Detail =
                unreadable.StatusCode == StatusCodes.Status413PayloadTooLarge
                    ? "The request is too large."
                    : "The request could not be read. "
                        + "Make sure that it is complete and well-formed.",
        },
        InvalidRequestException invalid => new HttpValidationProblemDetails(
            invalid.Errors.ToDictionary())
        {
            Status = StatusCodes.Status422UnprocessableEntity,
            Detail = invalid.Message,
        },
        NotFoundException => Problem(StatusCodes.Status404NotFound, exception),
        ConflictException => Problem(StatusCodes.Status409Conflict, exception),
        MailFormatException =>
            Problem(StatusCodes.Status422UnprocessableEntity, exception),
        DatabaseFormatException =>
            Problem(StatusCodes.Status422UnprocessableEntity, exception),
        DesktopUnavailableException =>
            Problem(StatusCodes.Status503ServiceUnavailable, exception),
        OtherUserException =>
            Problem(StatusCodes.Status403Forbidden, exception),
        ForeignCallerException =>
            Problem(StatusCodes.Status403Forbidden, exception),
        StaleDatabaseException =>
            Problem(StatusCodes.Status412PreconditionFailed, exception),
        DatabaseBusyException =>
            Problem(StatusCodes.Status503ServiceUnavailable, exception),
        ForeignOriginException =>
            Problem(StatusCodes.Status403Forbidden, exception),
        _ => null,
    };

    // No own client sends a request that cannot be read or bound, a switch of
    // an add-in that is not available, or a request to a route of the UI
    // without the origin and the key of the UI.
    private static bool ClientPreventsIt(Exception exception) => exception
        is InvalidRequestException { ClientPreventsIt: true }
        or DesktopUnavailableException { ClientPreventsIt: true }
        or ForeignCallerException
        or BadHttpRequestException { StatusCode: StatusCodes.Status400BadRequest };

    private static ProblemDetails Problem(int status, Exception exception) =>
        new() { Status = status, Detail = exception.Message };

    private ProblemDetails Unexpected(HttpContext httpContext, Exception exception)
    {
        LogUnexpected(exception, httpContext.Request.Method, httpContext.Request.Path);
        return new ProblemDetails { Status = StatusCodes.Status500InternalServerError };
    }

    [LoggerMessage("Refused {Method} {Path} with {StatusCode} ({ExceptionType}): {Detail}")]
    private partial void LogRefusal(
        LogLevel level,
        string method,
        string path,
        int statusCode,
        string exceptionType,
        string? detail);

    [LoggerMessage(LogLevel.Error, "{Method} {Path} failed with an unexpected exception.")]
    private partial void LogUnexpected(Exception exception, string method, string path);
}
