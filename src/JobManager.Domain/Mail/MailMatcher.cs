using System.Diagnostics.CodeAnalysis;
using System.Text.RegularExpressions;
using JobManager.Domain.Activities;

namespace JobManager.Domain.Mail;

// Suggests the applications that a mail can belong to. The user always confirms
// the choice.
public static partial class MailMatcher
{
    // Mail providers and job platforms send mail for many companies, so their
    // domain names no company.
    private static readonly HashSet<string> _sharedDomains =
    [
        "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com",
        "msn.com", "yahoo.com", "icloud.com", "me.com", "aol.com", "gmx.de",
        "gmx.net", "web.de", "t-online.de", "freenet.de", "posteo.de",
        "mailbox.org", "linkedin.com", "stepstone.de", "indeed.com", "xing.com",
        "softgarden.de", "softgarden.io", "personio.de", "personio.com",
        "greenhouse.io", "workday.com", "myworkday.com", "successfactors.com",
        "smartrecruiters.com", "join.com", "lever.co", "recruitee.com",
        "jobware.de", "monster.de", "glassdoor.com",
    ];

    private static readonly HashSet<string> _companyStopWords =
    [
        "gmbh", "mbh", "ag", "se", "kg", "kgaa", "co", "ohg", "gbr", "ug", "ev",
        "inc", "ltd", "llc", "plc", "corp", "group", "gruppe", "holding",
        "deutschland", "germany", "the", "und", "and", "der", "die", "das",
        "de",
    ];

    public static string[] ExtractAddresses(string? text) =>
        text is null
            ? []
            : [
                .. Address().Matches(
                    text).Select(m => m.Value.ToLowerInvariant()).Distinct()];

    public static string[] Counterparts(ParsedMail mail, string direction, IReadOnlySet<string> ownAddresses)
    {
        string[] addresses = direction == Directions.Outgoing
            ? [.. ExtractAddresses(mail.To), .. ExtractAddresses(mail.Cc)]
            : ExtractAddresses(mail.From);
        return [.. addresses.Where(a => !ownAddresses.Contains(a))];
    }

    public static IReadOnlyList<MailSuggestion> Suggest(
        ParsedMail mail,
        string direction,
        IReadOnlySet<string> ownAddresses,
        IReadOnlyList<MailCandidate> applications,
        IReadOnlyList<EarlierMail> earlierMails)
    {
        string[] counterparts = Counterparts(mail, direction, ownAddresses);
        var counterpartDomains = counterparts
            .Select(RegistrableDomain)
            .OfType<string>()
            .Where(domain => !_sharedDomains.Contains(domain))
            .ToHashSet();
        string bodyStart = mail.BodyText is { Length: > 5000 } body ? body[..5000] : mail.BodyText ?? "";

        var suggestions = new List<MailSuggestion>();
        foreach (MailCandidate application in applications)
        {
            int score = 0;
            var reasons = new List<string>();

            int sameAddressMails = earlierMails
                .Where(earlier =>
                    earlier.ApplicationId == application.ApplicationId)
                .Count(earlier => ExtractAddresses(earlier.From)
                    .Concat(ExtractAddresses(earlier.Recipients))
                    .Any(counterparts.Contains));
            if (sameAddressMails > 0)
            {
                score += 100 + (Math.Min(sameAddressMails - 1, 5) * 5);
                reasons.Add(sameAddressMails == 1
                    ? "earlier mail with this address"
                    : $"{sameAddressMails} earlier mails with this address");
            }

            string? urlDomain =
                Uri.TryCreate(application.Url, UriKind.Absolute, out Uri? url)
                ? RegistrableDomain(url.Host)
                : null;
            if (urlDomain is not null && !_sharedDomains.Contains(urlDomain) && counterpartDomains.Contains(urlDomain))
            {
                score += 60;
                reasons.Add("domain of the job ad");
            }

            string? token = CompanyToken(application.Company);
            if (token is not null)
            {
                if (counterpartDomains.Any(domain => domain.Replace("-", "").Contains(token)))
                {
                    score += 60;
                    reasons.Add("mail domain");
                }
                if (Contains(mail.FromName, token))
                {
                    score += 50;
                    reasons.Add("sender name");
                }
                if (Contains(mail.Subject, token))
                {
                    score += 40;
                    reasons.Add("subject");
                }
                else if (Contains(bodyStart, token))
                {
                    score += 15;
                    reasons.Add("mail text");
                }
            }

            if (score > 0)
            {
                suggestions.Add(new MailSuggestion(
                    application.ApplicationId,
                    score,
                    $"Matches {string.Join(", ", reasons)}"));
            }
        }

        return [.. suggestions.OrderByDescending(s => s.Score).Take(5)];
    }

    // For example "litware" for "LITWARE Hamburg GmbH".
    public static string? CompanyToken(string company) =>
        Words().Matches(company.ToLowerInvariant())
            .Select(m => m.Value)
            .FirstOrDefault(
                w => w.Length >= 3 && !_companyStopWords.Contains(w));

    [SuppressMessage(
        "Major Code Smell",
        "S6444:Pass a timeout to limit the execution time",
        Justification =
            "The pattern is an escaped literal between two word boundaries. "
            + "It matches in linear time, so no input can make it run long.")]
    private static bool Contains(string? text, string token) =>
        text is not null && Regex.IsMatch(
            text,
            $@"\b{Regex.Escape(token)}\b",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    // The last two labels: wrong for suffixes such as co.uk. That is accepted:
    // a match is only a suggestion, and the user picks the application.
    private static string? RegistrableDomain(string addressOrHost)
    {
        string host = addressOrHost.Contains('@') ? addressOrHost[(addressOrHost.IndexOf('@') + 1)..] : addressOrHost;
        string[] labels = host.ToLowerInvariant().Trim('.').Split('.');
        return labels.Length >= 2 ? $"{labels[^2]}.{labels[^1]}" : null;
    }

    [GeneratedRegex(@"[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+", RegexOptions.IgnoreCase)]
    private static partial Regex Address();

    [GeneratedRegex(@"[\p{L}\p{N}]+")]
    private static partial Regex Words();
}
