using System.Globalization;
using JobManager.Domain.Mail;

namespace JobManager.Tests.Unit.Domain.Mail;

public sealed class MailMatcherTests
{
    private static readonly HashSet<string> _noOwnAddresses = [];

    [Fact]
    public void ExtractAddresses_TextWithAddresses_ReturnsDistinctLowerCaseAddresses()
    {
        string[] addresses = MailMatcher.ExtractAddresses(
            "Anna Schmidt <Anna.Schmidt@Contoso-GmbH.example>; "
                + "anna.schmidt@contoso-gmbh.example, bob@hr.fabrikam.example");

        Assert.Equal(["anna.schmidt@contoso-gmbh.example", "bob@hr.fabrikam.example"], addresses);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("Anna Schmidt")]
    public void ExtractAddresses_NoAddress_ReturnsEmpty(string? text)
    {
        Assert.Empty(MailMatcher.ExtractAddresses(text));
    }

    [Fact]
    public void Counterparts_IncomingMail_ReturnsTheSender()
    {
        ParsedMail mail = Mail(from: "anna@contoso.example", to: "me@example.com; colleague@example.com");

        Assert.Equal(["anna@contoso.example"], MailMatcher.Counterparts(mail, "incoming", _noOwnAddresses));
    }

    [Fact]
    public void Counterparts_OutgoingMail_ReturnsRecipientsWithoutOwnAddresses()
    {
        ParsedMail mail = Mail(
            from: "me@example.com",
            to: "anna@contoso.example; me@example.com",
            cc: "bob@contoso.example");

        string[] counterparts = MailMatcher.Counterparts(mail, "outgoing", new HashSet<string> { "me@example.com" });

        Assert.Equal(["anna@contoso.example", "bob@contoso.example"], counterparts);
    }

    [Fact]
    public void Suggest_EarlierMailWithSameAddress_RanksThatApplicationFirst()
    {
        ParsedMail mail = Mail(from: "anna@contoso.example", subject: "Fabrikam: your interview");
        MailCandidate fabrikam = Application(1, "Fabrikam AG");
        MailCandidate northwind = Application(2, "Northwind Traders");

        IReadOnlyList<MailSuggestion> suggestions = MailMatcher.Suggest(
            mail,
            "incoming",
            _noOwnAddresses,
            [fabrikam, northwind],
            [new EarlierMail(2, "Anna <anna@contoso.example>", "me@example.com")]);

        Assert.Equal(
            [
                new MailSuggestion(
                    2,
                    100,
                    "Matches earlier mail with this address"),
                new MailSuggestion(1, 40, "Matches subject"),
            ],
            suggestions);
    }

    [Theory]
    [InlineData(3, 110, "Matches 3 earlier mails with this address")]
    [InlineData(6, 125, "Matches 6 earlier mails with this address")]
    [InlineData(7, 125, "Matches 7 earlier mails with this address")]
    public void Suggest_SeveralEarlierMails_RaisesTheScoreUpToALimit(int earlierMails, int score, string reason)
    {
        ParsedMail mail = Mail(from: "anna@contoso.example");
        var known = Enumerable.Range(0, earlierMails)
            .Select(
                _ => new EarlierMail(1, "anna@contoso.example", "me@example.com"))
            .ToList();

        IReadOnlyList<MailSuggestion> suggestions = MailMatcher.Suggest(
            mail,
            "incoming",
            _noOwnAddresses,
            [Application(1, "Northwind Traders")],
            known);

        Assert.Equal([new MailSuggestion(1, score, reason)], suggestions);
    }

    [Fact]
    public void Suggest_SenderDomainOfJobAd_MatchesTheAdAndTheCompanyDomain()
    {
        ParsedMail mail = Mail(from: "jobs@mail.contoso.example");
        MailCandidate contoso = Application(1, "Contoso GmbH", "https://careers.contoso.example/jobs/42");

        IReadOnlyList<MailSuggestion> suggestions =
            MailMatcher.Suggest(
                mail,
                "incoming",
                _noOwnAddresses,
                [contoso],
                []);

        Assert.Equal([new MailSuggestion(1, 120, "Matches domain of the job ad, mail domain")], suggestions);
    }

    [Fact]
    public void Suggest_SharedMailDomain_MatchesNeitherAdNorCompany()
    {
        ParsedMail mail = Mail(from: "noreply@stepstone.de");
        MailCandidate candidate = Application(1, "Stone Example Studio", "https://www.stepstone.de/job/42");

        Assert.Empty(MailMatcher.Suggest(mail, "incoming", _noOwnAddresses, [candidate], []));
    }

    [Fact]
    public void Suggest_CompanyInSenderNameAndSubject_AddsBothScores()
    {
        ParsedMail mail = Mail(from: "anna@gmail.com", fromName: "Anna from Contoso", subject: "Contoso interview");

        IReadOnlyList<MailSuggestion> suggestions = MailMatcher.Suggest(
            mail,
            "incoming",
            _noOwnAddresses,
            [Application(1, "Contoso GmbH")],
            []);

        Assert.Equal([new MailSuggestion(1, 90, "Matches sender name, subject")], suggestions);
    }

    [Fact]
    public void Suggest_UpperCaseCompanyInSubjectUnderTurkishCulture_SuggestsTheApplication()
    {
        ParsedMail mail = Mail(from: "anna@gmail.com", subject: "LITWARE Einladung");
        CultureInfo culture = CultureInfo.CurrentCulture;
        CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("tr-TR");
        try
        {
            IReadOnlyList<MailSuggestion> suggestions = MailMatcher.Suggest(
                mail,
                "incoming",
                _noOwnAddresses,
                [Application(1, "LITWARE Hamburg GmbH")],
                []);

            Assert.Equal([new MailSuggestion(1, 40, "Matches subject")], suggestions);
        }
        finally
        {
            CultureInfo.CurrentCulture = culture;
        }
    }

    [Fact]
    public void Suggest_CompanyOnlyInBodyStart_ScoresTheMailText()
    {
        ParsedMail mail = Mail(from: "anna@gmail.com", body: new string('x', 4980) + " contoso ");

        IReadOnlyList<MailSuggestion> suggestions = MailMatcher.Suggest(
            mail,
            "incoming",
            _noOwnAddresses,
            [Application(1, "Contoso GmbH")],
            []);

        Assert.Equal([new MailSuggestion(1, 15, "Matches mail text")], suggestions);
    }

    [Fact]
    public void Suggest_CompanyInSubjectAndBodyStart_ScoresOnlyTheSubject()
    {
        ParsedMail mail = Mail(from: "anna@gmail.com", subject: "Contoso interview", body: "Contoso invites you.");

        IReadOnlyList<MailSuggestion> suggestions = MailMatcher.Suggest(
            mail,
            "incoming",
            _noOwnAddresses,
            [Application(1, "Contoso GmbH")],
            []);

        Assert.Equal([new MailSuggestion(1, 40, "Matches subject")], suggestions);
    }

    [Fact]
    public void Suggest_CompanyOnlyAfterFirstFiveThousandCharacters_IsNotMatched()
    {
        ParsedMail mail = Mail(from: "anna@gmail.com", body: new string('x', 4999) + " contoso ");

        Assert.Empty(MailMatcher.Suggest(mail, "incoming", _noOwnAddresses, [Application(1, "Contoso GmbH")], []));
    }

    [Fact]
    public void Suggest_CompanyInsideALongerWord_IsNotMatched()
    {
        ParsedMail mail = Mail(from: "anna@gmail.com", subject: "Adatum consulting");

        Assert.Empty(MailMatcher.Suggest(mail, "incoming", _noOwnAddresses, [Application(1, "ADA SE")], []));
    }

    [Fact]
    public void Suggest_MoreThanFiveMatches_ReturnsTheFiveBestByScore()
    {
        ParsedMail mail = Mail(
            from: "anna@gmail.com",
            fromName: "Alpha Bravo Charlie",
            subject: "Alpha Delta Echo Foxtrot",
            body: "Golf");
        MailCandidate[] applications =
        [
            Application(1, "Golf GmbH"),
            Application(2, "Echo AG"),
            Application(3, "Alpha GmbH"),
            Application(4, "Bravo GmbH"),
            Application(5, "Delta GmbH"),
            Application(6, "Charlie GmbH"),
            Application(7, "Foxtrot GmbH"),
        ];

        IReadOnlyList<MailSuggestion> suggestions =
            MailMatcher.Suggest(
                mail,
                "incoming",
                _noOwnAddresses,
                applications,
                []);

        Assert.Equal(5, suggestions.Count);
        Assert.Equal(3, suggestions[0].ApplicationId);
        Assert.DoesNotContain(suggestions, suggestion => suggestion.ApplicationId == 1);
        Assert.Equal(
            suggestions.OrderByDescending(s => s.Score).Select(s => s.Score),
            suggestions.Select(s => s.Score));
    }

    [Theory]
    [InlineData("LITWARE Hamburg GmbH", "litware")]
    [InlineData("The Contoso Group GmbH", "contoso")]
    [InlineData("AB XY Cloud GmbH", "cloud")]
    [InlineData("Müller & Söhne KG", "müller")]
    public void CompanyToken_CompanyName_ReturnsFirstSpecificWord(string company, string token)
    {
        Assert.Equal(token, MailMatcher.CompanyToken(company));
    }

    [Theory]
    [InlineData("")]
    [InlineData("The Group GmbH")]
    [InlineData("AB XY")]
    public void CompanyToken_NoSpecificWord_ReturnsNull(string company)
    {
        Assert.Null(MailMatcher.CompanyToken(company));
    }

    private static ParsedMail Mail(
        string? from = null,
        string? fromName = null,
        string? to = null,
        string? cc = null,
        string subject = "Hello",
        string? body = null) =>
        new()
        {
            Subject = subject,
            From = from,
            FromName = fromName,
            To = to,
            Cc = cc,
            BodyText = body,
            AttachmentNames = [],
            FileName = "mail.eml",
            ContentType = "message/rfc822",
            Original = [],
        };

    private static MailCandidate Application(
        long id,
        string company,
        string? url = null) =>
        new(id, company, url);
}
