using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using JobManager.Application.Contracts;
using JobManager.Tests.Integration.Support;
using Microsoft.AspNetCore.Http;

namespace JobManager.Tests.Integration;

public sealed class ApplicationEndpointsTests : IAsyncDisposable
{
    private readonly JobManagerFactory _factory = new();
    private readonly HttpClient _client;

    public ApplicationEndpointsTests() => _client = _factory.CreateClient();

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task ListApplications_NoneSaved_ReturnsEmptyList()
    {
        using HttpResponseMessage response = await _client.GetAsync("/api/applications", Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Empty(await response.ReadAsync<ApplicationResponse[]>(Cancellation));
    }

    [Fact]
    public async Task ListApplications_SeveralSaved_ReturnsLatestStatusChangeFirst()
    {
        ApplicationDetailsResponse first = await _client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        ApplicationDetailsResponse second = await _client.CreateApplicationAsync("Fabrikam AG", Cancellation);
        await _client.CreateApplicationAsync("Woodgrove Bank", Cancellation);
        using HttpResponseMessage statusChange = await _client.PutAsJsonAsync(
            $"/api/applications/{first.Application.Id}/status",
            new { status = "inprogress" },
            Cancellation);
        using HttpResponseMessage laterEdit = await _client.PutAsJsonAsync(
            $"/api/applications/{second.Application.Id}",
            new
            {
                company = "Fabrikam AG",
                title = "Senior .NET Developer",
                notes = "Called back",
                status = "bookmarked",
            },
            Cancellation);
        Assert.Equal(HttpStatusCode.OK, laterEdit.StatusCode);

        using HttpResponseMessage response = await _client.GetAsync("/api/applications", Cancellation);

        ApplicationResponse[] applications = await response.ReadAsync<ApplicationResponse[]>(Cancellation);
        Assert.Equal(["Contoso GmbH", "Woodgrove Bank", "Fabrikam AG"], applications.Select(a => a.Company));
    }

    [Fact]
    public async Task CreateApplication_ValidInput_ReturnsCreatedDetailsThatReadBackUnchanged()
    {
        using HttpResponseMessage created = await _client.PostAsJsonAsync(
            "/api/applications",
            new
            {
                company = "  Contoso GmbH  ",
                title = "Senior .NET Developer",
                location = "Hamburg / Berlin",
                url = "https://jobs.example/contoso",
                source = "StepStone",
                employmentType = "Vollzeit",
                salary = "80.000 EUR",
                description = "C# and Azure",
                notes = "Referral by a friend",
                status = "inprogress",
                appliedOn = "2026-10-01",
            },
            Cancellation);

        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        string createdBody = await created.Content.ReadAsStringAsync(Cancellation);
        ApplicationDetailsResponse details = await created.ReadAsync<ApplicationDetailsResponse>(Cancellation);
        Assert.Equal($"/api/applications/{details.Application.Id}", created.Headers.Location?.OriginalString);
        Assert.Equal("Contoso GmbH", details.Application.Company);
        Assert.Equal("Hamburg / Berlin", details.Application.Location);
        Assert.Equal("inprogress", details.Application.Status);
        Assert.Null(details.Application.Stage);
        Assert.Equal(new DateOnly(2026, 10, 1), details.Application.AppliedOn);
        HistoryEntryResponse entry = Assert.Single(details.History);
        Assert.Equal(("status", "inprogress"), (entry.Field, entry.Value));

        string readBack = await _client.GetStringAsync(created.Headers.Location, Cancellation);
        Assert.Equal(createdBody, readBack);
    }

    [Fact]
    public async Task CreateApplication_BlankOptionalFields_StoresThemAsNotSet()
    {
        ApplicationDetailsResponse details =
            await _client.CreateApplicationAsync(
                new
                {
                    company = "Contoso GmbH",
                    title = "Developer",
                    location = "   ",
                    notes = "",
                    stage = " ",
                },
                Cancellation);

        Assert.Null(details.Application.Location);
        Assert.Null(details.Application.Notes);
        Assert.Null(details.Application.Stage);
    }

    [Fact]
    public async Task CreateApplication_NoStatus_StoresBookmarked()
    {
        ApplicationDetailsResponse details = await _client.CreateApplicationAsync("Contoso GmbH", Cancellation);

        Assert.Equal("bookmarked", details.Application.Status);
    }

    [Fact]
    public async Task CreateApplication_StageAppliedWithoutDate_SetsAppliedOnToToday()
    {
        DateOnly before = Today();
        ApplicationDetailsResponse details =
            await _client.CreateApplicationAsync(
                new
                {
                    company = "Contoso GmbH",
                    title = "Developer",
                    status = "inprogress",
                    stage = "applied",
                },
                Cancellation);
        DateOnly after = Today();

        Assert.Contains(details.Application.AppliedOn, new DateOnly?[] { before, after });
    }

    [Fact]
    public async Task CreateApplication_StageAppliedWithDate_KeepsTheDate()
    {
        ApplicationDetailsResponse details =
            await _client.CreateApplicationAsync(
                new
                {
                    company = "Contoso GmbH",
                    title = "Developer",
                    stage = "applied",
                    appliedOn = "2026-09-30",
                },
                Cancellation);

        Assert.Equal(new DateOnly(2026, 9, 30), details.Application.AppliedOn);
    }

    [Fact]
    public async Task CreateApplication_WithStage_RecordsStatusAndStageHistory()
    {
        ApplicationDetailsResponse details =
            await _client.CreateApplicationAsync(
                new
                {
                    company = "Contoso GmbH",
                    title = "Developer",
                    status = "inprogress",
                    stage = "interview1",
                },
                Cancellation);

        Assert.Equal(
            [("status", "inprogress"), ("stage", "interview1")],
            details.History.Select(entry => (entry.Field, entry.Value)));
        Assert.Null(details.Application.AppliedOn);
    }

    [Theory]
    [InlineData("title", "", "bookmarked", null, null)]
    [InlineData("status", "Developer", "applied", null, null)]
    [InlineData("stage", "Developer", "bookmarked", "hired", null)]
    [InlineData("appliedOn", "Developer", "bookmarked", null, "2026-02-30")]
    [InlineData("appliedOn", "Developer", "bookmarked", null, "01.10.2026")]
    public async Task CreateApplication_InvalidField_IsRefusedWithErrorForThatField(
        string field,
        string title,
        string status,
        string? stage,
        string? appliedOn)
    {
        var request = new ApplicationRequest
        {
            Company = "Contoso GmbH",
            Title = title,
            Status = status,
            Stage = stage,
            AppliedOn = appliedOn,
        };

        using HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/applications",
            request,
            Cancellation);

        await response.AssertInvalidFieldAsync(field, Cancellation);
        Assert.Empty(await _client.GetFromJsonAsync<ApplicationResponse[]>("/api/applications", Cancellation) ?? []);
    }

    [Fact]
    public async Task CreateApplication_CompanyOfOnlySpaces_IsRefusedWithErrorForTheCompany()
    {
        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Post,
            "/api/applications",
            """{"company":"   ","title":"Developer"}""",
            Cancellation);

        await response.AssertInvalidFieldAsync("company", Cancellation);
        Assert.Empty(await _client.GetFromJsonAsync<ApplicationResponse[]>("/api/applications", Cancellation) ?? []);
    }

    [Theory]
    [InlineData("""{"title":"Developer"}""")]
    [InlineData("""{"company":"Contoso GmbH"}""")]
    [InlineData("""{"company":null,"title":"Developer"}""")]
    [InlineData("""{"company":"Contoso GmbH","title":"Developer","status":null}""")]
    public async Task CreateApplication_RequiredValueMissingOrNull_ReturnsBadRequest(string body)
    {
        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Post,
            "/api/applications",
            body,
            Cancellation);

        await response.AssertUnreadableAsync(Cancellation);
        Assert.Empty(await _client.GetFromJsonAsync<ApplicationResponse[]>("/api/applications", Cancellation) ?? []);
    }

    [Fact]
    public async Task CreateApplication_MalformedJson_ReturnsBadRequest()
    {
        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Post,
            "/api/applications",
            """{"company":""",
            Cancellation);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task GetApplication_UnknownId_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.GetAsync("/api/applications/999", Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The application 999 does not exist.", Cancellation);
    }

    [Fact]
    public async Task UpdateApplication_FieldsChangedButStatusKept_AddsNoHistory()
    {
        ApplicationDetailsResponse created =
            await _client.CreateApplicationAsync(
                new
                {
                    company = "Contoso GmbH",
                    title = "Developer",
                    status = "inprogress",
                },
                Cancellation);
        string before = await _client.GetStringAsync($"/api/applications/{created.Application.Id}", Cancellation);

        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            $"/api/applications/{created.Application.Id}",
            new
            {
                company = "Contoso Hamburg GmbH",
                title = "Lead Developer",
                status = "inprogress",
            },
            Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        ApplicationDetailsResponse updated = await response.ReadAsync<ApplicationDetailsResponse>(Cancellation);
        Assert.Equal("Contoso Hamburg GmbH", updated.Application.Company);
        Assert.Equal("Lead Developer", updated.Application.Title);
        Assert.Single(updated.History);
        Assert.Equal(
            StatusChangedAtText(before),
            StatusChangedAtText(
                await response.Content.ReadAsStringAsync(Cancellation)));
    }

    [Fact]
    public async Task UpdateApplication_StatusAndStageChanged_AddsHistoryForBoth()
    {
        ApplicationDetailsResponse created = await _client.CreateApplicationAsync("Contoso GmbH", Cancellation);

        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            $"/api/applications/{created.Application.Id}",
            new
            {
                company = "Contoso GmbH",
                title = "Developer",
                status = "rejected",
                stage = "interview2",
            },
            Cancellation);

        ApplicationDetailsResponse updated = await response.ReadAsync<ApplicationDetailsResponse>(Cancellation);
        Assert.Equal(
            [
                ("status", "bookmarked"),
                ("status", "rejected"),
                ("stage", "interview2"),
            ],
            updated.History.Select(entry => (entry.Field, entry.Value)));
        Assert.True(updated.Application.StatusChangedAt > created.Application.StatusChangedAt);
    }

    [Fact]
    public async Task UpdateApplication_StageCleared_RecordsEmptyStage()
    {
        ApplicationDetailsResponse created =
            await _client.CreateApplicationAsync(
                new
                {
                    company = "Contoso GmbH",
                    title = "Developer",
                    status = "inprogress",
                    stage = "interview1",
                },
                Cancellation);

        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            $"/api/applications/{created.Application.Id}",
            new
            {
                company = "Contoso GmbH",
                title = "Developer",
                status = "inprogress",
                stage = "",
            },
            Cancellation);

        ApplicationDetailsResponse updated = await response.ReadAsync<ApplicationDetailsResponse>(Cancellation);
        Assert.Null(updated.Application.Stage);
        Assert.Equal(("stage", string.Empty), (updated.History[^1].Field, updated.History[^1].Value));
    }

    [Fact]
    public async Task UpdateApplication_UnknownId_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            "/api/applications/999",
            new { company = "Contoso GmbH", title = "Developer" },
            Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The application 999 does not exist.", Cancellation);
    }

    [Fact]
    public async Task UpdateApplication_InvalidInput_IsRefusedAndKeepsTheRecord()
    {
        ApplicationDetailsResponse created = await _client.CreateApplicationAsync("Contoso GmbH", Cancellation);

        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            $"/api/applications/{created.Application.Id}",
            new { company = "", title = "Developer" },
            Cancellation);

        await response.AssertInvalidFieldAsync("company", Cancellation);
        ApplicationDetailsResponse stored = await GetDetailsAsync(created.Application.Id);
        Assert.Equal("Contoso GmbH", stored.Application.Company);
    }

    [Fact]
    public async Task ChangeStatus_NewStatus_AddsHistoryAndMovesStatusChange()
    {
        ApplicationDetailsResponse created = await _client.CreateApplicationAsync("Contoso GmbH", Cancellation);

        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            $"/api/applications/{created.Application.Id}/status",
            new { status = "notapplied" },
            Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        ApplicationDetailsResponse updated = await response.ReadAsync<ApplicationDetailsResponse>(Cancellation);
        Assert.Equal("notapplied", updated.Application.Status);
        Assert.Equal(("status", "notapplied"), (updated.History[^1].Field, updated.History[^1].Value));
        Assert.True(updated.Application.StatusChangedAt > created.Application.StatusChangedAt);
    }

    [Fact]
    public async Task GetApplication_StatusChangedAndBack_ListsEachHistoryEntryWithItsOwnId()
    {
        long id = (await _client.CreateApplicationAsync("Contoso GmbH", Cancellation)).Application.Id;
        foreach (string status in new[] { "notapplied", "bookmarked" })
        {
            using HttpResponseMessage changed = await _client.PutAsJsonAsync(
                $"/api/applications/{id}/status",
                new { status },
                Cancellation);
            Assert.Equal(HttpStatusCode.OK, changed.StatusCode);
        }

        using var details = JsonDocument.Parse(
            await _client.GetStringAsync(
                $"/api/applications/{id}",
                Cancellation));

        long[] ids =
        [
            .. details.RootElement.GetProperty("history").EnumerateArray()
                .Select(entry => entry.GetProperty("id").GetInt64()),
        ];
        Assert.Equal(3, ids.Distinct().Count());
    }

    [Fact]
    public async Task ChangeStatus_SameStatus_AddsNoHistory()
    {
        ApplicationDetailsResponse created = await _client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        string before = await _client.GetStringAsync($"/api/applications/{created.Application.Id}", Cancellation);

        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            $"/api/applications/{created.Application.Id}/status",
            new { status = "bookmarked" },
            Cancellation);

        ApplicationDetailsResponse updated = await response.ReadAsync<ApplicationDetailsResponse>(Cancellation);
        Assert.Single(updated.History);
        Assert.Equal(
            StatusChangedAtText(before),
            StatusChangedAtText(
                await response.Content.ReadAsStringAsync(Cancellation)));
    }

    [Theory]
    [InlineData("""{"status":"interview1"}""")]
    [InlineData("""{"status":" rejected"}""")]
    public async Task ChangeStatus_UnknownStatus_IsRefusedWithStatusError(string body)
    {
        ApplicationDetailsResponse created = await _client.CreateApplicationAsync("Contoso GmbH", Cancellation);

        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Put,
            $"/api/applications/{created.Application.Id}/status",
            body,
            Cancellation);

        await response.AssertInvalidFieldAsync("status", Cancellation);
    }

    [Theory]
    [InlineData("""{"status":null}""")]
    [InlineData("""{}""")]
    public async Task ChangeStatus_MissingStatus_ReturnsBadRequest(string body)
    {
        ApplicationDetailsResponse created = await _client.CreateApplicationAsync("Contoso GmbH", Cancellation);

        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Put,
            $"/api/applications/{created.Application.Id}/status",
            body,
            Cancellation);

        await response.AssertUnreadableAsync(Cancellation);
    }

    [Fact]
    public async Task ChangeStatus_UnknownId_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            "/api/applications/999/status",
            new { status = "rejected" },
            Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The application 999 does not exist.", Cancellation);
    }

    [Fact]
    public async Task ChangeStage_Applied_AddsHistoryAndSetsAppliedOnToToday()
    {
        ApplicationDetailsResponse created = await _client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        DateOnly before = Today();

        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            $"/api/applications/{created.Application.Id}/stage",
            new { stage = "applied" },
            Cancellation);
        DateOnly after = Today();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        ApplicationDetailsResponse updated = await response.ReadAsync<ApplicationDetailsResponse>(Cancellation);
        Assert.Equal("applied", updated.Application.Stage);
        Assert.Contains(updated.Application.AppliedOn, new DateOnly?[] { before, after });
        Assert.Equal(("stage", "applied"), (updated.History[^1].Field, updated.History[^1].Value));
    }

    [Fact]
    public async Task ChangeStage_AppliedWithExistingDate_KeepsTheDate()
    {
        ApplicationDetailsResponse created =
            await _client.CreateApplicationAsync(
                new
                {
                    company = "Contoso GmbH",
                    title = "Developer",
                    appliedOn = "2026-09-01",
                },
                Cancellation);

        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            $"/api/applications/{created.Application.Id}/stage",
            new { stage = "applied" },
            Cancellation);

        ApplicationDetailsResponse updated = await response.ReadAsync<ApplicationDetailsResponse>(Cancellation);
        Assert.Equal(new DateOnly(2026, 9, 1), updated.Application.AppliedOn);
    }

    [Theory]
    [InlineData("""{"stage":"  "}""")]
    [InlineData("""{"stage":null}""")]
    public async Task ChangeStage_BlankStage_ClearsTheStage(string body)
    {
        ApplicationDetailsResponse created =
            await _client.CreateApplicationAsync(
                new
                {
                    company = "Contoso GmbH",
                    title = "Developer",
                    stage = "offer",
                },
                Cancellation);

        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Put,
            $"/api/applications/{created.Application.Id}/stage",
            body,
            Cancellation);

        ApplicationDetailsResponse updated = await response.ReadAsync<ApplicationDetailsResponse>(Cancellation);
        Assert.Null(updated.Application.Stage);
        Assert.Equal(("stage", string.Empty), (updated.History[^1].Field, updated.History[^1].Value));
    }

    [Fact]
    public async Task ChangeStage_SameStage_AddsNoHistory()
    {
        ApplicationDetailsResponse created =
            await _client.CreateApplicationAsync(
                new
                {
                    company = "Contoso GmbH",
                    title = "Developer",
                    stage = "onsite",
                },
                Cancellation);

        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            $"/api/applications/{created.Application.Id}/stage",
            new { stage = "onsite" },
            Cancellation);

        ApplicationDetailsResponse updated = await response.ReadAsync<ApplicationDetailsResponse>(Cancellation);
        Assert.Equal(created.History.Count, updated.History.Count);
    }

    [Fact]
    public async Task ChangeStage_UnknownStage_IsRefusedWithStageError()
    {
        ApplicationDetailsResponse created = await _client.CreateApplicationAsync("Contoso GmbH", Cancellation);

        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            $"/api/applications/{created.Application.Id}/stage",
            new { stage = "hired" },
            Cancellation);

        await response.AssertInvalidFieldAsync("stage", Cancellation);
    }

    [Fact]
    public async Task ChangeStage_UnknownId_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.PutAsJsonAsync(
            "/api/applications/999/stage",
            new { stage = "applied" },
            Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The application 999 does not exist.", Cancellation);
    }

    [Fact]
    public async Task DeleteApplication_Existing_RemovesItWithItsActivities()
    {
        ApplicationDetailsResponse created = await _client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        ActivityResponse note = await _client.CreateActivityAsync(
            created.Application.Id,
            new
            {
                kind = "note",
                startsAt = "2026-10-08T09:00:00+02:00",
                title = "Call back",
            },
            Cancellation);

        using HttpResponseMessage response = await _client.DeleteAsync(
            $"/api/applications/{created.Application.Id}",
            Cancellation);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        using HttpResponseMessage application = await _client.GetAsync(
            $"/api/applications/{created.Application.Id}",
            Cancellation);
        Assert.Equal(HttpStatusCode.NotFound, application.StatusCode);
        using HttpResponseMessage activity = await _client.GetAsync($"/api/activities/{note.Id}", Cancellation);
        Assert.Equal(HttpStatusCode.NotFound, activity.StatusCode);
    }

    [Fact]
    public async Task DeleteApplication_UnknownId_ReturnsNotFound()
    {
        using HttpResponseMessage response = await _client.DeleteAsync("/api/applications/999", Cancellation);

        await response.AssertProblemAsync(HttpStatusCode.NotFound, "The application 999 does not exist.", Cancellation);
    }

    private static DateOnly Today() => DateOnly.FromDateTime(DateTime.Today);

    private async Task<ApplicationDetailsResponse> GetDetailsAsync(long id)
    {
        using HttpResponseMessage response = await _client.GetAsync($"/api/applications/{id}", Cancellation);
        return await response.ReadAsync<ApplicationDetailsResponse>(Cancellation);
    }

    private static string StatusChangedAtText(string details)
    {
        using var document = JsonDocument.Parse(details);
        return document.RootElement.GetProperty("application").GetProperty("statusChangedAt").GetRawText();
    }
}
