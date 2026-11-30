using System.Net;
using System.Net.Http.Json;
using JobManager.Application.Contracts;
using JobManager.Domain.Desktop;
using JobManager.Tests.Integration.Support;
using JobManager.Tests.Integration.Support.Doubles;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.Sqlite;

namespace JobManager.Tests.Integration;

public sealed class ActivityEndpointsTests : IAsyncDisposable
{
    private readonly JobManagerFactory _factory = new();
    private readonly HttpClient _client;

    public ActivityEndpointsTests() => _client = _factory.CreateClient();

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task CreateActivity_ValidInput_ReturnsCreatedActivityThatReadsBackUnchanged()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");

        using HttpResponseMessage created = await _client.PostAsJsonAsync(
            $"/api/applications/{applicationId}/activities",
            new
            {
                kind = "phone",
                direction = "outgoing",
                startsAt = "2030-01-15T10:00:00+01:00",
                endsAt = "2030-01-15T10:30:00+01:00",
                title = "  First call  ",
                participants = "Anna Schmidt",
                location = "Teams",
                notes = "Ask about the team",
            },
            Cancellation);

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        string createdBody = await created.Content.ReadAsStringAsync(Cancellation);
        ActivityResponse activity = await created.ReadAsync<ActivityResponse>(Cancellation);
        Assert.Equal($"/api/activities/{activity.Id}", created.Headers.Location?.OriginalString);
        Assert.Equal(applicationId, activity.ApplicationId);
        Assert.Equal("First call", activity.Title);
        Assert.Equal(new DateTimeOffset(2030, 1, 15, 9, 0, 0, TimeSpan.Zero), activity.StartsAt);
        Assert.Equal(TimeSpan.Zero, activity.StartsAt.Offset);
        Assert.False(activity.Done);
        Assert.Empty(activity.Files);

        string readBack = await _client.GetStringAsync(created.Headers.Location, Cancellation);
        Assert.Equal(createdBody, readBack);
    }

    [Fact]
    public async Task CreateActivity_EndEqualsStart_IsAccepted()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");

        ActivityResponse activity = await _client.CreateActivityAsync(
            applicationId,
            new
            {
                kind = "video",
                startsAt = "2030-01-15T10:00:00Z",
                endsAt = "2030-01-15T10:00:00Z",
                title = "Interview",
            },
            Cancellation);

        Assert.Equal(activity.StartsAt, activity.EndsAt);
    }

    [Theory]
    [InlineData("kind", "letter", null, false)]
    [InlineData("direction", "email", "sideways", false)]
    [InlineData("endsAt", "phone", null, true)]
    public async Task CreateActivity_InvalidField_IsRefusedWithErrorForThatField(
        string field,
        string kind,
        string? direction,
        bool endsBeforeItStarts)
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        DateTimeOffset startsAt = new(2030, 1, 15, 10, 0, 0, TimeSpan.Zero);
        var request = new CreateActivityRequest
        {
            Kind = kind,
            Direction = direction,
            StartsAt = startsAt,
            EndsAt = endsBeforeItStarts ? startsAt.AddSeconds(-1) : null,
            Title = "x",
        };

        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            $"/api/applications/{applicationId}/activities",
            request,
            Cancellation);

        await response.AssertInvalidFieldAsync(field, Cancellation);
        Assert.Empty(await ListAsync(applicationId));
    }

    [Theory]
    [InlineData("kind", """{"kind":" ","startsAt":"2030-01-15T10:00:00Z","title":"x"}""")]
    [InlineData("title", """{"kind":"note","startsAt":"2030-01-15T10:00:00Z","title":"   "}""")]
    public async Task CreateActivity_FieldOfOnlySpaces_IsRefusedWithErrorForThatField(string field, string body)
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");

        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Post,
            $"/api/applications/{applicationId}/activities",
            body,
            Cancellation);

        await response.AssertInvalidFieldAsync(field, Cancellation);
        Assert.Empty(await ListAsync(applicationId));
    }

    [Theory]
    [InlineData("""{"startsAt":"2030-01-15T10:00:00Z","title":"x"}""")]
    [InlineData("""{"kind":"note","title":"x"}""")]
    [InlineData("""{"kind":"note","startsAt":"2030-01-15T10:00:00Z"}""")]
    [InlineData("""{"kind":"note","startsAt":null,"title":"x"}""")]
    public async Task CreateActivity_RequiredValueMissingOrNull_ReturnsBadRequest(string body)
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");

        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Post,
            $"/api/applications/{applicationId}/activities",
            body,
            Cancellation);

        await response.AssertUnreadableAsync(Cancellation);
        Assert.Empty(await ListAsync(applicationId));
    }

    [Fact]
    public async Task CreateActivity_UnknownApplication_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/applications/999/activities",
            new
            {
                kind = "note",
                startsAt = "2030-01-15T10:00:00Z",
                title = "x",
            },
            Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The application 999 does not exist.", Cancellation);
    }

    [Fact]
    public async Task ListActivities_SeveralActivities_ReturnsLatestStartFirstAndNewerFirstOnTies()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        long earliest = await CreateNoteAsync(applicationId, "2030-01-01T09:00:00Z");
        long latest = await CreateNoteAsync(applicationId, "2030-01-03T09:00:00Z");
        long middleOlder = await CreateNoteAsync(applicationId, "2030-01-02T09:00:00Z");
        long middleNewer = await CreateNoteAsync(applicationId, "2030-01-02T09:00:00Z");

        ActivityResponse[] activities = await ListAsync(applicationId);

        Assert.Equal([latest, middleNewer, middleOlder, earliest], activities.Select(a => a.Id));
    }

    [Fact]
    public async Task ListActivities_OtherApplication_IsNotListed()
    {
        long contoso = await CreateApplicationAsync("Contoso GmbH");
        long fabrikam = await CreateApplicationAsync("Fabrikam AG");
        await CreateNoteAsync(fabrikam, "2030-01-01T09:00:00Z");

        Assert.Empty(await ListAsync(contoso));
    }

    [Fact]
    public async Task ListActivities_UnknownApplication_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.GetAsync("/api/applications/999/activities", Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The application 999 does not exist.", Cancellation);
    }

    [Fact]
    public async Task GetActivity_UnknownId_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.GetAsync("/api/activities/999", Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The activity 999 does not exist.", Cancellation);
    }

    [Fact]
    public async Task UpdateActivity_WithoutDone_ChangesFieldsAndKeepsDone()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        long reminderId = (await _client.CreateActivityAsync(
            applicationId,
            new
            {
                kind = "reminder",
                startsAt = "2030-01-15T10:00:00Z",
                title = "Follow up",
                done = true,
            },
            Cancellation)).Id;

        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            $"/api/activities/{reminderId}",
            new
            {
                kind = "reminder",
                startsAt = "2030-01-20T10:00:00Z",
                title = "Follow up again",
            },
            Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        ActivityResponse updated = await response.ReadAsync<ActivityResponse>(Cancellation);
        Assert.Equal("Follow up again", updated.Title);
        Assert.Equal(new DateTimeOffset(2030, 1, 20, 10, 0, 0, TimeSpan.Zero), updated.StartsAt);
        Assert.True(updated.Done);
        Assert.Equal(applicationId, updated.ApplicationId);
    }

    [Fact]
    public async Task UpdateActivity_OtherApplication_MovesTheActivity()
    {
        long contoso = await CreateApplicationAsync("Contoso GmbH");
        long fabrikam = await CreateApplicationAsync("Fabrikam AG");
        long noteId = await CreateNoteAsync(contoso, "2030-01-01T09:00:00Z");

        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            $"/api/activities/{noteId}",
            new
            {
                applicationId = fabrikam,
                kind = "note",
                startsAt = "2030-01-01T09:00:00Z",
                title = "Note",
            },
            Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Empty(await ListAsync(contoso));
        Assert.Equal([noteId], (await ListAsync(fabrikam)).Select(a => a.Id));
    }

    [Fact]
    public async Task UpdateActivity_UnknownTargetApplication_ReturnsNotFound()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        long noteId = await CreateNoteAsync(applicationId, "2030-01-01T09:00:00Z");

        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            $"/api/activities/{noteId}",
            new
            {
                applicationId = 999,
                kind = "note",
                startsAt = "2030-01-01T09:00:00Z",
                title = "Note",
            },
            Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The application 999 does not exist.", Cancellation);
        Assert.Single(await ListAsync(applicationId));
    }

    [Fact]
    public async Task UpdateActivity_UnknownId_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            "/api/activities/999",
            new
            {
                kind = "note",
                startsAt = "2030-01-01T09:00:00Z",
                title = "Note",
            },
            Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The activity 999 does not exist.", Cancellation);
    }

    [Fact]
    public async Task UpdateActivity_InvalidInput_IsRefusedAndKeepsTheActivity()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        long noteId = await CreateNoteAsync(applicationId, "2030-01-01T09:00:00Z");

        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            $"/api/activities/{noteId}",
            new
            {
                kind = "note",
                startsAt = "2030-01-01T09:00:00Z",
                title = "",
            },
            Cancellation);

        await response.AssertInvalidFieldAsync("title", Cancellation);
        Assert.Equal("Note", (await GetAsync(noteId)).Title);
    }

    [Fact]
    public async Task UpdateActivity_ImportedMail_KeepsTheMailContent()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        using HttpResponseMessage imported = await _client.ImportMailAsync(
            MailFiles.Eml("update-keeps-content@contoso-gmbh.example"),
            Cancellation,
            applicationId);
        ActivityResponse mail = await imported.ReadAsync<ActivityResponse>(Cancellation);

        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            $"/api/activities/{mail.Id}",
            new
            {
                kind = "email",
                direction = "incoming",
                startsAt = mail.StartsAt,
                title = "Renamed mail",
            },
            Cancellation);

        ActivityResponse updated = await response.ReadAsync<ActivityResponse>(Cancellation);
        Assert.Equal("Renamed mail", updated.Title);
        Assert.Equal(mail.Body, updated.Body);
        Assert.Equal(mail.EmailFrom, updated.EmailFrom);
        Assert.Equal(mail.EmailTo, updated.EmailTo);
        Assert.Equal(mail.Files.Select(f => f.Id), updated.Files.Select(f => f.Id));
    }

    [Fact]
    public async Task SetDone_TrueThenFalse_StoresEachValue()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        long reminderId = (await _client.CreateActivityAsync(
            applicationId,
            new
            {
                kind = "reminder",
                startsAt = "2030-01-15T10:00:00Z",
                title = "Follow up",
            },
            Cancellation)).Id;

        using HttpResponseMessage done = await _client.PutAsJsonAsync(
            $"/api/activities/{reminderId}/done",
            new { done = true },
            Cancellation);
        Assert.True((await done.ReadAsync<ActivityResponse>(Cancellation)).Done);
        Assert.True((await GetAsync(reminderId)).Done);

        using HttpResponseMessage open = await _client.PutAsJsonAsync(
            $"/api/activities/{reminderId}/done",
            new { done = false },
            Cancellation);
        Assert.False((await open.ReadAsync<ActivityResponse>(Cancellation)).Done);
        Assert.False((await GetAsync(reminderId)).Done);
    }

    [Fact]
    public async Task SetDone_UnknownId_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            "/api/activities/999/done",
            new { done = true },
            Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The activity 999 does not exist.", Cancellation);
    }

    [Fact]
    public async Task DeleteActivity_Existing_RemovesIt()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        long noteId = await CreateNoteAsync(applicationId, "2030-01-01T09:00:00Z");

        using HttpResponseMessage response = await _client.DeleteAsync($"/api/activities/{noteId}", Cancellation);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        using HttpResponseMessage readBack = await _client.GetAsync($"/api/activities/{noteId}", Cancellation);
        Assert.Equal(HttpStatusCode.NotFound, readBack.StatusCode);
    }

    [Fact]
    public async Task DeleteActivity_UnknownId_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.DeleteAsync("/api/activities/999", Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The activity 999 does not exist.", Cancellation);
    }

    [Fact]
    public async Task GetHtml_MailWithHtmlBody_ReturnsTheHtml()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        using HttpResponseMessage imported = await _client.ImportMailAsync(
            MailFiles.HtmlEmlWithAttachment(
                "html@contoso-gmbh.example",
                "<p>Hallo <b>Alex</b></p>"),
            Cancellation,
            applicationId);
        ActivityResponse mail = await imported.ReadAsync<ActivityResponse>(Cancellation);

        using HttpResponseMessage response = await _client.GetAsync($"/api/activities/{mail.Id}/html", Cancellation);

        Assert.True(mail.HasHtml);
        Assert.Equal("Agenda.pdf", mail.EmailAttachments);
        Assert.Equal("<p>Hallo <b>Alex</b></p>", (await response.ReadAsync<ActivityHtmlResponse>(Cancellation)).Html);
    }

    [Fact]
    public async Task GetHtml_ActivityWithoutHtml_ReturnsNull()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        long noteId = await CreateNoteAsync(applicationId, "2030-01-01T09:00:00Z");

        using HttpResponseMessage response = await _client.GetAsync($"/api/activities/{noteId}/html", Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Null((await response.ReadAsync<ActivityHtmlResponse>(Cancellation)).Html);
    }

    [Fact]
    public async Task GetHtml_UnknownId_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.GetAsync("/api/activities/999/html", Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The activity 999 does not exist.", Cancellation);
    }

    [Fact]
    public async Task Calendar_Range_ReturnsScheduledKindsInRangeByStart()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        long phone = await CreateKindAsync(applicationId, "phone", "2030-03-05T09:00:00Z");
        await CreateKindAsync(applicationId, "note", "2030-03-05T10:00:00Z");
        long reminder = await CreateKindAsync(applicationId, "reminder", "2030-03-02T09:00:00Z");
        await CreateKindAsync(applicationId, "video", "2030-04-20T09:00:00Z");
        long onsite = await CreateKindAsync(applicationId, "onsite", "2030-03-09T09:00:00Z");
        long atStart = await CreateKindAsync(applicationId, "video", "2030-03-01T00:00:00Z");
        await CreateKindAsync(applicationId, "phone", "2030-04-01T00:00:00Z");

        AgendaItemResponse[] items = await GetAgendaAsync(
            "/api/calendar?from=2030-03-01T00:00:00Z&to=2030-04-01T00:00:00Z");

        Assert.Equal([atStart, reminder, phone, onsite], items.Select(item => item.Id));
        AgendaItemResponse first = items[0];
        Assert.Equal(
            ("Contoso GmbH", "Senior .NET Developer", "bookmarked"),
            (first.Company, first.ApplicationTitle, first.ApplicationStatus));
    }

    [Fact]
    public async Task Calendar_RangeWithOffset_ComparesTheMomentsInUtc()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        long call = await CreateKindAsync(applicationId, "phone", "2030-03-05T10:00:00Z");

        AgendaItemResponse[] items = await GetAgendaAsync(
            "/api/calendar?from=2030-03-05T10:30:00%2B01:00"
                + "&to=2030-03-05T12:00:00%2B01:00");

        Assert.Equal([call], items.Select(item => item.Id));
    }

    [Fact]
    public async Task Calendar_MissingRange_ReturnsBadRequest()
    {
        using HttpResponseMessage response = await _client.GetAsync("/api/calendar", Cancellation);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Agenda_FromTime_ReturnsOpenRemindersAndLaterAppointmentsByStart()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        long laterVideo = await CreateKindAsync(applicationId, "video", "2030-05-03T09:00:00Z");
        long oldReminder = await CreateKindAsync(applicationId, "reminder", "2029-01-01T09:00:00Z");
        await _client.CreateActivityAsync(
            applicationId,
            new
            {
                kind = "reminder",
                startsAt = "2029-02-01T09:00:00Z",
                title = "Done already",
                done = true,
            },
            Cancellation);
        await CreateKindAsync(applicationId, "phone", "2030-04-30T09:00:00Z");
        long laterPhone = await CreateKindAsync(applicationId, "phone", "2030-05-02T09:00:00Z");
        await CreateKindAsync(applicationId, "note", "2030-05-04T09:00:00Z");
        long atFrom = await CreateKindAsync(applicationId, "onsite", "2030-05-01T00:00:00Z");

        AgendaItemResponse[] items = await GetAgendaAsync("/api/agenda?from=2030-05-01T00:00:00Z");

        Assert.Equal([oldReminder, atFrom, laterPhone, laterVideo], items.Select(item => item.Id));
    }

    [Fact]
    public async Task GetFile_ImportedMail_ReturnsOriginalBytesWithTypeAndName()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        string eml = MailFiles.Eml("file@contoso-gmbh.example");
        using HttpResponseMessage imported = await _client.ImportMailAsync(
            eml,
            Cancellation,
            applicationId,
            "Termin.eml");
        ActivityFileResponse file = Assert.Single((await imported.ReadAsync<ActivityResponse>(Cancellation)).Files);

        using HttpResponseMessage response = await _client.GetAsync($"/api/activity-files/{file.Id}", Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("message/rfc822", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal("Termin.eml", response.Content.Headers.ContentDisposition?.FileNameStar);
        Assert.Equal(
            System.Text.Encoding.UTF8.GetBytes(eml),
            await response.Content.ReadAsByteArrayAsync(Cancellation));
    }

    [Fact]
    public async Task GetFile_UnknownId_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.GetAsync("/api/activity-files/999", Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The file 999 does not exist.", Cancellation);
    }

    [Fact]
    public async Task OpenFile_ImportedMail_OpensTheStoredCopy()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        string eml = MailFiles.Eml("open@contoso-gmbh.example");
        using HttpResponseMessage imported = await _client.ImportMailAsync(
            eml,
            Cancellation,
            applicationId,
            "Termin.eml");
        ActivityFileResponse file = Assert.Single((await imported.ReadAsync<ActivityResponse>(Cancellation)).Files);

        using HttpResponseMessage response = await _client.PostAsync(
            $"/api/activity-files/{file.Id}/open",
            null,
            Cancellation);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        OpenedMailFile opened = Assert.Single(_factory.Shell.MailFiles);
        Assert.Equal("Termin.eml", opened.FileName);
        Assert.Equal(System.Text.Encoding.UTF8.GetBytes(eml), opened.Content);
    }

    [Fact]
    public async Task OpenFile_NoMailProgram_ReturnsServiceUnavailableWithTheMessage()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        using HttpResponseMessage imported = await _client.ImportMailAsync(
            MailFiles.Eml("no-program@contoso-gmbh.example"),
            Cancellation,
            applicationId);
        ActivityFileResponse file = Assert.Single((await imported.ReadAsync<ActivityResponse>(Cancellation)).Files);
        _factory.Shell.Failure = DesktopFailures.NoMailProgram();

        using HttpResponseMessage response = await _client.PostAsync(
            $"/api/activity-files/{file.Id}/open",
            null,
            Cancellation);

        await response.AssertProblemAsync(
            HttpStatusCode.ServiceUnavailable,
            "No program is set up to open this mail file. "
                + "Use Save to keep a copy.",
            Cancellation);
    }

    [Fact]
    public async Task OpenFile_StoredFileIsNotAMail_ReturnsConflictAndOpensNothing()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        long noteId = await CreateNoteAsync(applicationId, "2030-01-01T09:00:00Z");
        long fileId = await StoreFileAsync(noteId, "notes.txt");

        using HttpResponseMessage response = await _client.PostAsync(
            $"/api/activity-files/{fileId}/open",
            null,
            Cancellation);

        await response.AssertProblemAsync(
            HttpStatusCode.Conflict,
            "Only mail files can be opened directly.",
            Cancellation);
        Assert.Empty(_factory.Shell.MailFiles);
    }

    [Fact]
    public async Task OpenFile_FileNamedLikeAMailWithAnotherContentType_ReturnsConflictAndOpensNothing()
    {
        long applicationId = await CreateApplicationAsync("Contoso GmbH");
        long noteId = await CreateNoteAsync(applicationId, "2030-01-01T09:00:00Z");
        long fileId = await StoreFileAsync(noteId, "Termin.eml");

        using HttpResponseMessage response = await _client.PostAsync(
            $"/api/activity-files/{fileId}/open",
            null,
            Cancellation);

        await response.AssertProblemAsync(
            HttpStatusCode.Conflict,
            "Only mail files can be opened directly.",
            Cancellation);
        Assert.Empty(_factory.Shell.MailFiles);
    }

    [Fact]
    public async Task OpenFile_UnknownId_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.PostAsync(
            "/api/activity-files/999/open",
            null,
            Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The file 999 does not exist.", Cancellation);
    }

    // No route stores a file that is not a mail, so the test writes the row
    // itself.
    private async Task<long> StoreFileAsync(long activityId, string fileName)
    {
        var options = new SqliteConnectionStringBuilder { DataSource = _factory.DatabasePath, Pooling = false };
        await using var connection = new SqliteConnection(options.ToString());
        await connection.OpenAsync(Cancellation);
        await using SqliteCommand command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO activity_files
                (activity_id, file_name, content_type, size, data, created_at)
            VALUES
                ($activityId, $fileName, 'text/plain', 3, x'616263',
                 '2026-10-08 10:00:00+00:00')
            RETURNING id
            """;
        command.Parameters.AddWithValue("$activityId", activityId);
        command.Parameters.AddWithValue("$fileName", fileName);
        return Assert.IsType<long>(await command.ExecuteScalarAsync(Cancellation));
    }

    private async Task<long> CreateApplicationAsync(string company) =>
        (await _client.CreateApplicationAsync(company, Cancellation))
            .Application.Id;

    private async Task<long> CreateNoteAsync(
        long applicationId,
        string startsAt) =>
        (await _client.CreateActivityAsync(
            applicationId,
            new { kind = "note", startsAt, title = "Note" },
            Cancellation)).Id;

    private async Task<long> CreateKindAsync(
        long applicationId,
        string kind,
        string startsAt) =>
        (await _client.CreateActivityAsync(applicationId, new
        {
            kind,
            startsAt,
            title = kind,
        }, Cancellation))
            .Id;

    private async Task<ActivityResponse[]> ListAsync(long applicationId)
    {
        using HttpResponseMessage response = await _client.GetAsync(
            $"/api/applications/{applicationId}/activities",
            Cancellation);
        return await response.ReadAsync<ActivityResponse[]>(Cancellation);
    }

    private async Task<ActivityResponse> GetAsync(long activityId)
    {
        using HttpResponseMessage response = await _client.GetAsync($"/api/activities/{activityId}", Cancellation);
        return await response.ReadAsync<ActivityResponse>(Cancellation);
    }

    private async Task<AgendaItemResponse[]> GetAgendaAsync(string url)
    {
        using HttpResponseMessage response = await _client.GetAsync(url, Cancellation);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.ReadAsync<AgendaItemResponse[]>(Cancellation);
    }
}
