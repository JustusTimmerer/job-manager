using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using JobManager.Application.Contracts;
using JobManager.Tests.Integration.Support;
using Microsoft.AspNetCore.Http;

namespace JobManager.Tests.Integration;

public sealed class MailEndpointsTests : IAsyncDisposable
{
    private readonly JobManagerFactory _factory = new();
    private readonly HttpClient _client;

    public MailEndpointsTests() => _client = _factory.CreateClient();

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task ImportMail_WithApplication_StoresIncomingMailWithItsFile()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        string eml = MailFiles.Eml("import@contoso-gmbh.example");

        using HttpResponseMessage response = await _client.ImportMailAsync(
            eml,
            Cancellation,
            applicationId,
            "Termin bestätigt.eml");

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        ActivityResponse mail = await response.ReadAsync<ActivityResponse>(Cancellation);
        Assert.Equal($"/api/activities/{mail.Id}", response.Headers.Location?.OriginalString);
        Assert.Equal(("email", "incoming"), (mail.Kind, mail.Direction));
        Assert.Equal("Termin bestätigt", mail.Title);
        Assert.Equal(new DateTimeOffset(2026, 10, 7, 8, 15, 0, TimeSpan.Zero), mail.StartsAt);
        Assert.Equal("Anna Schmidt <anna.schmidt@contoso-gmbh.example>", mail.Participants);
        Assert.Equal("Anna Schmidt <anna.schmidt@contoso-gmbh.example>", mail.EmailFrom);
        Assert.Equal("Alex <alex@example.com>", mail.EmailTo);
        Assert.Equal("Wir freuen uns auf das Gespräch am Montag.", mail.Body);
        Assert.False(mail.HasHtml);
        ActivityFileResponse file = Assert.Single(mail.Files);
        Assert.Equal(("Termin bestätigt.eml", "message/rfc822"), (file.FileName, file.ContentType));
        Assert.Equal(System.Text.Encoding.UTF8.GetByteCount(eml), file.Size);
        Assert.Equal(0, _factory.Window.BringToFrontCalls);
    }

    [Fact]
    public async Task ImportMail_SameMessageTwice_ReturnsConflict()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        string eml = MailFiles.Eml("twice@contoso-gmbh.example");
        using HttpResponseMessage first = await _client.ImportMailAsync(eml, Cancellation, applicationId);

        using HttpResponseMessage second = await _client.ImportMailAsync(eml, Cancellation, applicationId);

        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        await second.AssertProblemAsync(
            HttpStatusCode.Conflict,
            "This mail is already attached to this application.",
            Cancellation);
        Assert.Single(await ListActivitiesAsync(applicationId));
    }

    [Fact]
    public async Task ImportMail_UnknownApplication_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.ImportMailAsync(
            MailFiles.Eml("unknown-application@contoso-gmbh.example"),
            Cancellation,
            applicationId: 999);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The application 999 does not exist.", Cancellation);
    }

    [Fact]
    public async Task ImportMail_EmptyFile_IsRefusedAndStoresNothing()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");

        using HttpResponseMessage response = await _client.ImportMailAsync(string.Empty, Cancellation, applicationId);

        await response.AssertInvalidFieldAsync("file", Cancellation);
        Assert.Empty(await ListActivitiesAsync(applicationId));
    }

    [Fact]
    public async Task ImportMail_NoMail_IsRefusedAsUnreadableAndStoresNothing()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");

        using HttpResponseMessage response = await _client.ImportMailAsync(
            "This is no mail at all.",
            Cancellation,
            applicationId);

        await response.AssertProblemAsync(
            HttpStatusCode.UnprocessableEntity,
            "The file is not a mail in .msg or .eml format.",
            Cancellation);
        Assert.Empty(await ListActivitiesAsync(applicationId));
    }

    [Fact]
    public async Task ImportMail_UnknownDirectionHeader_IsRefusedAndKeepsNoPendingMail()
    {
        using HttpResponseMessage response = await _client.ImportMailAsync(
            MailFiles.Eml("sideways@contoso-gmbh.example"),
            Cancellation,
            headers: new Dictionary<string, string>
            {
                ["X-Mail-Direction"] = "sideways",
            });

        await response.AssertInvalidFieldAsync("direction", Cancellation);
        Assert.Empty(await ListPendingAsync());
    }

    [Fact]
    public async Task ImportMail_WithoutApplication_WaitsForTheUserAndBringsWindowToFront()
    {
        using HttpResponseMessage response = await _client.ImportMailAsync(
            MailFiles.Eml("pending@contoso-gmbh.example"),
            Cancellation,
            fileName: "Termin.eml");

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        Guid id = (await response.ReadAsync<PendingMailCreatedResponse>(Cancellation)).Id;
        Assert.Equal(1, _factory.Window.BringToFrontCalls);
        PendingMailSummaryResponse summary = Assert.Single(await ListPendingAsync());
        Assert.Equal(
            (id, "Termin bestätigt", "anna.schmidt@contoso-gmbh.example",
                "Anna Schmidt"),
            (summary.Id, summary.Subject, summary.From, summary.FromName));
    }

    [Fact]
    public async Task TakeMail_PendingMail_ReturnsItOnceAndKeepsItAvailableById()
    {
        Guid id = await _client.SendPendingMailAsync(MailFiles.Eml("take@contoso-gmbh.example"), Cancellation);

        using HttpResponseMessage taken = await _client.PostAsync("/api/mail-captures/take", null, Cancellation);
        using HttpResponseMessage again = await _client.PostAsync("/api/mail-captures/take", null, Cancellation);
        using HttpResponseMessage byId = await _client.GetAsync($"/api/mail-captures/{id}", Cancellation);

        Assert.Equal(HttpStatusCode.OK, taken.StatusCode);
        PendingMailResponse pending = await taken.ReadAsync<PendingMailResponse>(Cancellation);
        Assert.Equal(id, pending.Id);
        Assert.Equal("Termin bestätigt", pending.Subject);
        Assert.Equal("incoming", pending.Direction);
        Assert.Equal("Mail.eml", pending.FileName);
        Assert.Equal("Wir freuen uns auf das Gespräch am Montag.", pending.BodyText);
        Assert.Empty(pending.AttachedTo);
        Assert.Equal(HttpStatusCode.NoContent, again.StatusCode);
        Assert.Equal(HttpStatusCode.OK, byId.StatusCode);
    }

    [Fact]
    public async Task TakeMail_NoPendingMail_ReturnsNoContent()
    {
        using HttpResponseMessage response = await _client.PostAsync("/api/mail-captures/take", null, Cancellation);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    [Fact]
    public async Task GetPendingMail_UnknownId_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.GetAsync(
            $"/api/mail-captures/{Guid.NewGuid()}",
            Cancellation);

        await response.AssertProblemAsync(
            HttpStatusCode.NotFound,
            "This mail is no longer waiting. Send it again from Outlook.",
            Cancellation);
    }

    [Fact]
    public async Task ListPendingMails_Several_ListsOldestMailFirst()
    {
        await _client.SendPendingMailAsync(
            MailFiles.Eml(
                "ten@contoso-gmbh.example",
                subject: "Ten",
                date: "Wed, 07 Oct 2026 10:00:00 +0000"),
            Cancellation);
        await _client.SendPendingMailAsync(
            MailFiles.Eml(
                "eight@contoso-gmbh.example",
                subject: "Eight",
                date: "Wed, 07 Oct 2026 08:00:00 +0000"),
            Cancellation);
        await _client.SendPendingMailAsync(
            MailFiles.Eml(
                "nine@contoso-gmbh.example",
                subject: "Nine",
                date: "Wed, 07 Oct 2026 09:00:00 +0000"),
            Cancellation);

        PendingMailSummaryResponse[] pending = await ListPendingAsync();

        Assert.Equal(["Eight", "Nine", "Ten"], pending.Select(mail => mail.Subject));
    }

    [Fact]
    public async Task TakeMail_EarlierMailWithSameAddress_SuggestsThatApplicationFirst()
    {
        long fabrikam = await CreateApplicationAsync("Fabrikam AG");
        long northwind = await CreateApplicationAsync("Northwind Traders");
        using HttpResponseMessage earlier = await _client.ImportMailAsync(
            MailFiles.Eml(
                "earlier@contoso-gmbh.example",
                subject: "Ihre Bewerbung bei Fabrikam"),
            Cancellation,
            northwind);
        await _client.SendPendingMailAsync(
            MailFiles.Eml("later@contoso-gmbh.example", subject: "Fabrikam: Termin"),
            Cancellation);

        using HttpResponseMessage taken = await _client.PostAsync("/api/mail-captures/take", null, Cancellation);

        PendingMailResponse pending = await taken.ReadAsync<PendingMailResponse>(Cancellation);
        Assert.Equal([northwind, fabrikam], pending.Suggestions.Select(s => s.ApplicationId));
        Assert.Contains("earlier mail with this address", pending.Suggestions[0].Reason, StringComparison.Ordinal);
        Assert.Contains("subject", pending.Suggestions[1].Reason, StringComparison.Ordinal);
    }

    [Fact]
    public async Task TakeMail_EarlierMailWithTheAddressInCcOnly_SuggestsThatApplication()
    {
        long northwind = await CreateApplicationAsync("Northwind Traders");
        using HttpResponseMessage earlier = await _client.ImportMailAsync(
            MailFiles.Eml(
                "cc-only@example.com",
                from: "Alex <alex@example.com>",
                to: "",
                cc: "Anna Schmidt <anna.schmidt@contoso-gmbh.example>",
                subject: "Unterlagen"),
            Cancellation,
            northwind);
        Assert.Equal(HttpStatusCode.Created, earlier.StatusCode);
        await _client.SendPendingMailAsync(
            MailFiles.Eml("reply@contoso-gmbh.example", subject: "Termin"),
            Cancellation);

        using HttpResponseMessage taken = await _client.PostAsync("/api/mail-captures/take", null, Cancellation);

        PendingMailResponse pending = await taken.ReadAsync<PendingMailResponse>(Cancellation);
        MailSuggestionResponse suggestion = Assert.Single(pending.Suggestions);
        Assert.Equal(northwind, suggestion.ApplicationId);
        Assert.Contains("earlier mail with this address", suggestion.Reason, StringComparison.Ordinal);
    }

    [Fact]
    public async Task TakeMail_MessageAlreadyAttached_ListsTheApplication()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        string eml = MailFiles.Eml("attached-before@contoso-gmbh.example");
        using HttpResponseMessage imported = await _client.ImportMailAsync(eml, Cancellation, applicationId);
        await _client.SendPendingMailAsync(eml, Cancellation);

        using HttpResponseMessage taken = await _client.PostAsync("/api/mail-captures/take", null, Cancellation);

        Assert.Equal([applicationId], (await taken.ReadAsync<PendingMailResponse>(Cancellation)).AttachedTo);
    }

    [Fact]
    public async Task AttachMail_ToExistingApplication_StoresMailAndChangesStatusAndStage()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        Guid id = await _client.SendPendingMailAsync(MailFiles.Eml("attach@contoso-gmbh.example"), Cancellation);

        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            $"/api/mail-captures/{id}/attach",
            new { applicationId, status = "inprogress", stage = "interview1" },
            Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        AttachedMailResponse attached = await response.ReadAsync<AttachedMailResponse>(Cancellation);
        Assert.Equal(applicationId, attached.ApplicationId);
        Assert.Equal(("email", "Termin bestätigt"), (attached.Activity.Kind, attached.Activity.Title));
        ApplicationDetailsResponse details = await GetApplicationAsync(applicationId);
        Assert.Equal(("inprogress", "interview1"), (details.Application.Status, details.Application.Stage));
        Assert.Equal([attached.Activity.Id], (await ListActivitiesAsync(applicationId)).Select(a => a.Id));
        using HttpResponseMessage pending = await _client.GetAsync($"/api/mail-captures/{id}", Cancellation);
        Assert.Equal(HttpStatusCode.NotFound, pending.StatusCode);
    }

    [Fact]
    public async Task AttachMail_ToNewApplication_CreatesItInProgressAtStageApplied()
    {
        Guid id = await _client.SendPendingMailAsync(
            MailFiles.Eml("new-application@contoso-gmbh.example"),
            Cancellation);

        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            $"/api/mail-captures/{id}/attach",
            new
            {
                newCompany = "Contoso GmbH",
                newTitle = "Senior .NET Developer",
            },
            Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        AttachedMailResponse attached = await response.ReadAsync<AttachedMailResponse>(Cancellation);
        ApplicationDetailsResponse details = await GetApplicationAsync(attached.ApplicationId);
        Assert.Equal(
            ("Contoso GmbH", "Senior .NET Developer"),
            (details.Application.Company, details.Application.Title));
        Assert.Equal(("inprogress", "applied"), (details.Application.Status, details.Application.Stage));
        Assert.NotNull(details.Application.AppliedOn);
    }

    [Fact]
    public async Task AttachMail_ToNewApplicationWithOtherStatus_SetsNoStage()
    {
        Guid id = await _client.SendPendingMailAsync(MailFiles.Eml("bookmarked@contoso-gmbh.example"), Cancellation);

        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            $"/api/mail-captures/{id}/attach",
            new
            {
                newCompany = "Contoso GmbH",
                newTitle = "Developer",
                status = "bookmarked",
            },
            Cancellation);

        AttachedMailResponse attached = await response.ReadAsync<AttachedMailResponse>(Cancellation);
        ApplicationDetailsResponse details = await GetApplicationAsync(attached.ApplicationId);
        Assert.Equal(("bookmarked", null), (details.Application.Status, details.Application.Stage));
    }

    [Fact]
    public async Task AttachMail_ToNewApplicationWithoutCompany_IsRefusedAndKeepsTheMailPending()
    {
        Guid id = await _client.SendPendingMailAsync(MailFiles.Eml("no-company@contoso-gmbh.example"), Cancellation);

        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            $"/api/mail-captures/{id}/attach",
            new { newTitle = "Developer" },
            Cancellation);

        await response.AssertInvalidFieldAsync("newCompany", Cancellation);
        Assert.Single(await ListPendingAsync());
    }

    [Theory]
    [InlineData("status", """{"newCompany":"Contoso GmbH","newTitle":"Developer","status":"applied"}""")]
    [InlineData("stage", """{"newCompany":"Contoso GmbH","newTitle":"Developer","stage":"hired"}""")]
    [InlineData("direction", """{"newCompany":"Contoso GmbH","newTitle":"Developer","direction":"sideways"}""")]
    public async Task AttachMail_UnknownStatusStageOrDirection_IsRefusedAndKeepsTheMailPending(
        string field,
        string body)
    {
        Guid id = await _client.SendPendingMailAsync(MailFiles.Eml($"{field}@contoso-gmbh.example"), Cancellation);

        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Post,
            $"/api/mail-captures/{id}/attach",
            body,
            Cancellation);

        await response.AssertInvalidFieldAsync(field, Cancellation);
        Assert.Single(await ListPendingAsync());
    }

    [Theory]
    [InlineData("newCompany")]
    [InlineData("newTitle")]
    public async Task AttachMail_ExistingApplicationWithNewCompanyOrTitle_IsRefusedAndKeepsTheMailPending(
        string field)
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        Guid id = await _client.SendPendingMailAsync(MailFiles.Eml($"{field}@contoso-gmbh.example"), Cancellation);

        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            $"/api/mail-captures/{id}/attach",
            new Dictionary<string, object>
            {
                ["applicationId"] = applicationId,
                [field] = "Fabrikam",
            },
            Cancellation);

        await response.AssertInvalidFieldAsync(field, Cancellation);
        Assert.Single(await ListPendingAsync());
    }

    [Fact]
    public async Task AttachMail_NoLongerPending_ReturnsNotFound()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");

        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            $"/api/mail-captures/{Guid.NewGuid()}/attach",
            new { applicationId },
            Cancellation);

        await response.AssertProblemAsync(
            HttpStatusCode.NotFound,
            "This mail is no longer waiting. Send it again from Outlook.",
            Cancellation);
    }

    [Fact]
    public async Task AttachMail_UnknownApplication_ReturnsNotFoundAndKeepsTheMailPending()
    {
        Guid id = await _client.SendPendingMailAsync(
            MailFiles.Eml("unknown-target@contoso-gmbh.example"),
            Cancellation);

        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            $"/api/mail-captures/{id}/attach",
            new { applicationId = 999 },
            Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The application 999 does not exist.", Cancellation);
        Assert.Single(await ListPendingAsync());
    }

    [Fact]
    public async Task AttachMail_AlreadyAttachedToThatApplication_ReturnsConflict()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        string eml = MailFiles.Eml("conflict@contoso-gmbh.example");
        using HttpResponseMessage imported = await _client.ImportMailAsync(eml, Cancellation, applicationId);
        Guid id = await _client.SendPendingMailAsync(eml, Cancellation);

        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            $"/api/mail-captures/{id}/attach",
            new { applicationId },
            Cancellation);

        await response.AssertProblemAsync(
            HttpStatusCode.Conflict,
            "This mail is already attached to this application.",
            Cancellation);
        Assert.Single(await ListActivitiesAsync(applicationId));
    }

    [Fact]
    public async Task AttachMail_DirectionGiven_StoresThatDirection()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        Guid id = await _client.SendPendingMailAsync(MailFiles.Eml("direction@contoso-gmbh.example"), Cancellation);

        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            $"/api/mail-captures/{id}/attach",
            new { applicationId, direction = "outgoing" },
            Cancellation);

        AttachedMailResponse attached = await response.ReadAsync<AttachedMailResponse>(Cancellation);
        Assert.Equal("outgoing", attached.Activity.Direction);
    }

    [Fact]
    public async Task DiscardMail_Pending_RemovesIt()
    {
        Guid id = await _client.SendPendingMailAsync(MailFiles.Eml("discard@contoso-gmbh.example"), Cancellation);

        using HttpResponseMessage response = await _client.DeleteAsync($"/api/mail-captures/{id}", Cancellation);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Empty(await ListPendingAsync());
    }

    [Fact]
    public async Task DiscardMail_NoLongerPending_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.DeleteAsync(
            $"/api/mail-captures/{Guid.NewGuid()}",
            Cancellation);

        await response.AssertProblemAsync(
            HttpStatusCode.NotFound,
            "This mail is no longer waiting. Send it again from Outlook.",
            Cancellation);
    }

    [Fact]
    public async Task ImportMail_OwnAddressesHeader_MarksAMailFromThemOutgoingAndStoresNoAddress()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");

        using HttpResponseMessage response = await _client.ImportMailAsync(
            MailFiles.Eml(
                "outgoing@example.com",
                from: "Alex <alex@example.com>",
                to: "Anna Schmidt <anna.schmidt@contoso-gmbh.example>"),
            Cancellation,
            applicationId,
            headers: OwnAddresses("Alex <Alex@Example.com>"));

        ActivityResponse mail = await response.ReadAsync<ActivityResponse>(Cancellation);
        Assert.Equal("outgoing", mail.Direction);
        Assert.Equal("Anna Schmidt <anna.schmidt@contoso-gmbh.example>", mail.Participants);
        Assert.Empty(await ReadSettingsAsync());
    }

    [Fact]
    public async Task ImportMail_FileFromAnAddressThatAnEarlierMailReported_CountsAsIncoming()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        using HttpResponseMessage reporting = await _client.ImportMailAsync(
            MailFiles.Eml("reporting@contoso-gmbh.example"),
            Cancellation,
            applicationId,
            headers: OwnAddresses("alex@example.com"));

        using HttpResponseMessage response = await _client.ImportMailAsync(
            MailFiles.Eml(
                "dropped@example.com",
                from: "Alex <alex@example.com>",
                to: "Anna Schmidt <anna.schmidt@contoso-gmbh.example>"),
            Cancellation,
            applicationId);

        Assert.Equal(HttpStatusCode.Created, reporting.StatusCode);
        ActivityResponse mail = await response.ReadAsync<ActivityResponse>(Cancellation);
        Assert.Equal("incoming", mail.Direction);
    }

    [Fact]
    public async Task ImportMail_WithoutApplicationFileFromAnAddressThatAnEarlierMailReported_WaitsAsIncoming()
    {
        using HttpResponseMessage reporting = await _client.ImportMailAsync(
            MailFiles.Eml("reporting-pending@contoso-gmbh.example"),
            Cancellation,
            headers: OwnAddresses("alex@example.com"));

        Guid id = await _client.SendPendingMailAsync(
            MailFiles.Eml(
                "dropped-pending@example.com",
                from: "Alex <alex@example.com>",
                to: "Anna Schmidt <anna.schmidt@contoso-gmbh.example>"),
            Cancellation);

        Assert.Equal(HttpStatusCode.Accepted, reporting.StatusCode);
        Assert.Equal("incoming", (await GetPendingAsync(id)).Direction);
    }

    [Fact]
    public async Task TakeMail_OwnAddressesReportedWithTheMail_KeepsThemOffTheSuggestions()
    {
        long contoso = await CreateApplicationAsync("Contoso GmbH");
        long litware = await CreateApplicationAsync("Litware Inc");
        using HttpResponseMessage earlier = await _client.ImportMailAsync(
            MailFiles.Eml(
                "sent-to-litware@example.com",
                from: "Alex <alex@example.com>",
                to: "hr@litware.example",
                subject: "Bewerbung"),
            Cancellation,
            litware,
            headers: new Dictionary<string, string>
            {
                ["X-Mail-Direction"] = "outgoing",
            });
        using HttpResponseMessage sent = await _client.ImportMailAsync(
            MailFiles.Eml(
                "copy-to-self@example.com",
                from: "Alex <alex@example.com>",
                to: "Alex <alex@example.com>",
                cc: "Anna Schmidt <anna.schmidt@contoso-gmbh.example>",
                subject: "Unterlagen"),
            Cancellation,
            headers: OwnAddresses("alex@example.com"));

        using HttpResponseMessage taken = await _client.PostAsync("/api/mail-captures/take", null, Cancellation);

        Assert.Equal(HttpStatusCode.Created, earlier.StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, sent.StatusCode);
        PendingMailResponse pending = await taken.ReadAsync<PendingMailResponse>(Cancellation);
        Assert.Equal("outgoing", pending.Direction);
        Assert.Equal([contoso], pending.Suggestions.Select(s => s.ApplicationId));
    }

    [Fact]
    public async Task ImportMail_DirectionHeader_OverridesTheDetectedDirection()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");

        using HttpResponseMessage response = await _client.ImportMailAsync(
            MailFiles.Eml("header-direction@contoso-gmbh.example"),
            Cancellation,
            applicationId,
            headers: new Dictionary<string, string>
            {
                ["X-Mail-Direction"] = "outgoing",
            });

        ActivityResponse mail = await response.ReadAsync<ActivityResponse>(Cancellation);
        Assert.Equal("outgoing", mail.Direction);
        Assert.Equal("Alex <alex@example.com>", mail.Participants);
    }

    private static Dictionary<string, string> OwnAddresses(string addresses) =>
        new() { ["X-Own-Addresses"] = addresses };

    private async Task<long> CreateApplicationAsync(string company) =>
        (await _client.CreateApplicationAsync(company, Cancellation))
            .Application.Id;

    private async Task<ApplicationDetailsResponse> GetApplicationAsync(long id)
    {
        using HttpResponseMessage response = await _client.GetAsync($"/api/applications/{id}", Cancellation);
        return await response.ReadAsync<ApplicationDetailsResponse>(Cancellation);
    }

    private async Task<ActivityResponse[]> ListActivitiesAsync(long applicationId)
    {
        using HttpResponseMessage response = await _client.GetAsync(
            $"/api/applications/{applicationId}/activities",
            Cancellation);
        return await response.ReadAsync<ActivityResponse[]>(Cancellation);
    }

    private async Task<PendingMailResponse> GetPendingAsync(Guid id)
    {
        using HttpResponseMessage response = await _client.GetAsync($"/api/mail-captures/{id}", Cancellation);
        return await response.ReadAsync<PendingMailResponse>(Cancellation);
    }

    private async Task<Dictionary<string, JsonElement>> ReadSettingsAsync()
    {
        using HttpResponseMessage response = await _client.GetAsync("/api/settings", Cancellation);
        return await response.ReadAsync<Dictionary<string, JsonElement>>(Cancellation);
    }

    private async Task<PendingMailSummaryResponse[]> ListPendingAsync()
    {
        using HttpResponseMessage response = await _client.GetAsync("/api/mail-captures", Cancellation);
        return await response.ReadAsync<PendingMailSummaryResponse[]>(Cancellation);
    }
}
