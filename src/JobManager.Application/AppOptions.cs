using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace JobManager.Application;

public sealed class AppOptions
{
    // The extension and the Outlook add-in have this port built in. README
    // "Change the port" lists every copy.
    public const int DefaultPort = 47811;

    public int Port { get; set; } = DefaultPort;

    public Uri? DevelopmentUIUrl { get; set; }

    // Only the window of Job Manager learns this key, through its channel to
    // the server, and hands it to its own page. A browser extension cannot
    // read it. A new one at every start, unless JOBMANAGER_WINDOW_KEY sets it.
    public string WindowKey { get; set; } = NewWindowKey();

    public Uri UIUrl => DevelopmentUIUrl ?? new Uri($"http://127.0.0.1:{Port}/");

    public IReadOnlyList<string> AllowedOrigins => DevelopmentUIUrl is null
        ? [$"http://127.0.0.1:{Port}", $"http://localhost:{Port}"]
        : [
            $"http://127.0.0.1:{Port}",
            $"http://localhost:{Port}",
            DevelopmentUIUrl.GetLeftPart(UriPartial.Authority),
        ];

    internal static bool TryReadPort(string? value, out int port)
    {
        port = DefaultPort;

        // Only an unset variable means the shipped port. A blank one is
        // refused.
        return value is null
            || int.TryParse(
                value,
                NumberStyles.None,
                CultureInfo.InvariantCulture,
                out port)
            && port is >= 1 and <= 65535;
    }

    public bool IsWindowKey(string candidate) =>
        CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(candidate),
            Encoding.UTF8.GetBytes(WindowKey));

    private static string NewWindowKey() =>
        Convert.ToHexString(RandomNumberGenerator.GetBytes(32));

    internal static bool TryReadDevelopmentUIUrl(string? value, out Uri? url)
    {
        url = null;
        if (string.IsNullOrWhiteSpace(value))
        {
            return true;
        }

        return Uri.TryCreate(value, UriKind.Absolute, out url)
            && (url.Scheme == Uri.UriSchemeHttp
                || url.Scheme == Uri.UriSchemeHttps);
    }
}
