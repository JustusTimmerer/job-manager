using Microsoft.AspNetCore.Http;
using Microsoft.Net.Http.Headers;

namespace JobManager.Application.OriginBoundary;

// An extension may only hand over what the user still confirms in the app.
// Firefox and Thunderbird send the same kind of origin, so a route is allowed
// by its endpoint, not by its sender.
internal static class ExtensionAccess
{
    private const string ChromeExtensionScheme = "chrome-extension://";

    private const string MozExtensionScheme = "moz-extension://";

    private static readonly ExtensionRoute[] _routes =
    [
        new(
            "/api/captures",
            [ChromeExtensionScheme, MozExtensionScheme],
            ["content-type"],
            RefusesApplicationId: false),

        // With an application id, the mail is stored at once.
        new(
            "/api/mail-imports",
            [MozExtensionScheme],
            ["content-type", "x-file-name", "x-mail-direction", "x-own-addresses"],
            RefusesApplicationId: true),
    ];

    public static bool IsPreflight(HttpRequest request) =>
        HttpMethods.IsOptions(request.Method)
        && request.Headers.ContainsKey(HeaderNames.AccessControlRequestMethod);

    // Firefox and Thunderbird do not apply a host permission that names a
    // port, so they send a preflight first. Chrome applies it and sends none.
    public static bool TryAnswerPreflight(HttpContext context, string origin)
    {
        HttpRequest request = context.Request;
        ExtensionRoute? route = Find(
            request,
            origin,
            request.Headers.AccessControlRequestMethod.ToString());
        if (route is null
            || !origin.StartsWith(MozExtensionScheme, StringComparison.Ordinal)
            || !route.AllowsHeaders(request.Headers.AccessControlRequestHeaders))
        {
            return false;
        }

        HttpResponse response = context.Response;
        response.StatusCode = StatusCodes.Status204NoContent;
        response.Headers.AccessControlAllowMethods = HttpMethods.Post;
        response.Headers.AccessControlAllowHeaders =
            string.Join(", ", route.RequestHeaders);
        AllowReading(response, origin);
        return true;
    }

    public static bool Admits(HttpRequest request, string origin) =>
        Find(request, origin, request.Method) is not null;

    // Without the header on the answer, the add-in cannot read it, also a
    // refusal or an error, and takes Job Manager for not running. So it goes
    // on every answer to a send on these routes, whatever decides it.
    public static void LetMozExtensionReadAnswer(HttpContext context)
    {
        HttpRequest request = context.Request;
        string origin = request.Headers.Origin.ToString();
        if (!HttpMethods.IsPost(request.Method)
            || !origin.StartsWith(MozExtensionScheme, StringComparison.Ordinal)
            || !Array.Exists(_routes, route => route.HasPath(request)))
        {
            return;
        }

        HttpResponse response = context.Response;
        response.OnStarting(() =>
        {
            AllowReading(response, origin);
            return Task.CompletedTask;
        });
    }

    private static ExtensionRoute? Find(
        HttpRequest request,
        string origin,
        string method) =>
        HttpMethods.IsPost(method)
            ? Array.Find(_routes, route => route.Matches(request, origin))
            : null;

    private static void AllowReading(HttpResponse response, string origin)
    {
        response.Headers.AccessControlAllowOrigin = origin;
        response.Headers.Append(HeaderNames.Vary, HeaderNames.Origin);
    }

    private sealed record ExtensionRoute(
        string Path,
        IReadOnlyList<string> Schemes,
        IReadOnlyList<string> RequestHeaders,
        bool RefusesApplicationId)
    {
        public bool HasPath(HttpRequest request) =>
            request.Path.Equals(Path, StringComparison.OrdinalIgnoreCase);

        public bool Matches(HttpRequest request, string origin) =>
            HasPath(request)
            && Schemes.Any(scheme =>
                origin.StartsWith(scheme, StringComparison.Ordinal))
            && !(RefusesApplicationId
                && request.Query.ContainsKey("applicationId"));

        public bool AllowsHeaders(IEnumerable<string?> requested) =>
            requested
                .SelectMany(list => (list ?? "").Split(','))
                .Select(header => header.Trim())
                .Where(header => header.Length > 0)
                .All(header => RequestHeaders.Contains(
                    header,
                    StringComparer.OrdinalIgnoreCase));
    }
}
