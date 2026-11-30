using System.Linq.Expressions;
using JobManager.Domain.Activities;

namespace JobManager.Application.Contracts;

public sealed record ActivityHtmlResponse
{
    public static Expression<Func<Activity, ActivityHtmlResponse>> Projection =>
        activity => new ActivityHtmlResponse { Html = activity.EmailHtml };

    public required string? Html { get; init; }
}
