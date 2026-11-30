using System.Globalization;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text.RegularExpressions;
using JobManager.OutlookAddin.Diagnostics;
using JobManager.OutlookAddin.Mail;

namespace JobManager.OutlookAddin.Import;

internal static class MailImporter
{
    public const int DefaultPort = 47811;

    private static readonly Regex _problemDetail = ProblemMember("detail");

    private static readonly Regex _problemTitle = ProblemMember("title");

    public const string PortVariable = "JOBMANAGER_PORT";

    public static bool TryReadPort(string? value, out int port)
    {
        port = DefaultPort;
        return value is null
            || int.TryParse(
                value,
                NumberStyles.None,
                CultureInfo.InvariantCulture,
                out port)
            && port is >= 1 and <= 65535;
    }

    public static async Task<ImportSummary> ImportAllAsync(
        IReadOnlyList<ExportedMail> mails,
        string[] ownAddresses,
        int port)
    {
        var summary = new ImportSummary();
        using var handler = new HttpClientHandler { UseProxy = false };
        using var client = new HttpClient(handler)
        {
            Timeout = TimeSpan.FromSeconds(100),
        };
        for (int index = 0; index < mails.Count; index++)
        {
            ExportedMail mail = mails[index];
            try
            {
                using var request = new HttpRequestMessage(
                    HttpMethod.Post,
                    $"http://127.0.0.1:{port}/api/mail-imports");
                request.Content = new ByteArrayContent(mail.Data);
                request.Content.Headers.ContentType =
                    new MediaTypeHeaderValue("application/octet-stream");
                request.Headers.TryAddWithoutValidation(
                    "X-File-Name",
                    Uri.EscapeDataString(mail.FileName));
                request.Headers.TryAddWithoutValidation(
                    "X-Mail-Direction",
                    mail.Direction);
                if (ownAddresses.Length > 0)
                {
                    request.Headers.TryAddWithoutValidation(
                        "X-Own-Addresses",
                        string.Join(",", ownAddresses));
                }

                using HttpResponseMessage response = await client
                    .SendAsync(request)
                    .ConfigureAwait(false);
                if (response.IsSuccessStatusCode)
                {
                    summary.Imported++;
                    continue;
                }
                string body = await response.Content
                    .ReadAsStringAsync()
                    .ConfigureAwait(false);
                string reason = ProblemMessage(body) ?? response.ReasonPhrase;
                summary.Errors.Add($"{mail.Subject}: {reason}");
            }
            catch (HttpRequestException exception)
                when (IsRefused(exception))
            {
                SwallowedExceptions.Expected("importing one mail", exception);
                summary.NotSent.AddRange(
                    mails.Skip(index).Select(unsent => unsent.Subject));
                break;
            }
            catch (HttpRequestException exception)
            {
                SwallowedExceptions.Expected("importing one mail", exception);
                string detail =
                    exception.InnerException?.Message ?? exception.Message;
                summary.Errors.Add(
                    $"{mail.Subject}: The connection to Job Manager failed. "
                        + detail);
            }
            catch (TaskCanceledException exception)
            {
                SwallowedExceptions.Expected("importing one mail", exception);
                summary.Errors.Add(
                    $"{mail.Subject}: Job Manager did not answer in time.");
            }
            catch (Exception exception)
            {
                SwallowedExceptions.Unexpected("importing one mail", exception);
                summary.Errors.Add($"{mail.Subject}: {exception.Message}");
            }
        }
        return summary;
    }

    internal static string? ProblemMessage(string body) =>
        MemberValue(_problemDetail, body) ?? MemberValue(_problemTitle, body);

    private static bool IsRefused(HttpRequestException exception) =>
        exception.InnerException is WebException
        {
            Status: WebExceptionStatus.ConnectFailure,
        };

    private static string? MemberValue(Regex member, string body)
    {
        Match match = member.Match(body);
        return match.Success ? Regex.Unescape(match.Groups[1].Value) : null;
    }

    private static Regex ProblemMember(string name) =>
        new(
            $"\"{name}\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"",
            RegexOptions.None,
            TimeSpan.FromSeconds(1));
}
