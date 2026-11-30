using System.Globalization;
using System.Net.Http.Json;
using JobManager.Application.Contracts;
using JobManager.Tests.Integration.Support;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Time.Testing;

namespace JobManager.Tests.Integration;

// The text that Microsoft.Data.Sqlite wrote stays readable, sortable and
// comparable.
public sealed class StoredTimeFormatTests
{
    private static readonly DateTimeOffset _wholeSecond = new(2026, 10, 7, 15, 54, 54, TimeSpan.Zero);
    private static readonly DateTimeOffset _halfSecondLater = _wholeSecond.AddMilliseconds(500);

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task ApplicationList_RowsWrittenInTheOldFormat_ReadsTheMomentsAndOrdersByThem()
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();
        await client.GetAsync("/api/applications", Cancellation);
        InsertApplication(factory.DatabasePath, "Contoso GmbH", _wholeSecond);
        InsertApplication(factory.DatabasePath, "Fabrikam AG", _halfSecondLater);

        List<ApplicationResponse>? applications =
            await client.GetFromJsonAsync<List<ApplicationResponse>>(
                "/api/applications",
                Json.Options,
                Cancellation);

        Assert.NotNull(applications);
        Assert.Equal(
            [("Fabrikam AG", _halfSecondLater), ("Contoso GmbH", _wholeSecond)],
            applications.Select(
                application => (
                    application.Company,
                    application.StatusChangedAt)));
    }

    [Fact]
    public async Task CreateApplication_FixedClock_StoresTheTextThatMicrosoftDataSqliteWrote()
    {
        var clock = new FakeTimeProvider(_wholeSecond.AddTicks(1_234_567));
        clock.SetLocalTimeZone(
            TimeZoneInfo.CreateCustomTimeZone(
                "Plus two",
                TimeSpan.FromHours(2),
                "Plus two",
                "Plus two"));
        await using JobManagerFactory factory = new JobManagerFactory().WithClock(clock);
        using HttpClient client = factory.CreateClient();

        ApplicationDetailsResponse created = await client.CreateApplicationAsync("Contoso GmbH", Cancellation);

        string stored = ReadText(
            factory.DatabasePath,
            "SELECT created_at FROM applications "
                + $"WHERE id = {created.Application.Id}");
        Assert.Equal(TextThatMicrosoftDataSqliteWrites(clock.GetUtcNow()), stored);
        Assert.Equal("2026-10-07 15:54:54.1234567+00:00", stored);
    }

    [Fact]
    public async Task Calendar_FromBetweenTwoOldRows_ReturnsOnlyTheLaterOne()
    {
        await using var factory = new JobManagerFactory();
        using HttpClient client = factory.CreateClient();
        ApplicationDetailsResponse application = await client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        InsertCall(factory.DatabasePath, application.Application.Id, "Earlier call", _wholeSecond);
        InsertCall(factory.DatabasePath, application.Application.Id, "Later call", _halfSecondLater);
        string from = Uri.EscapeDataString(_wholeSecond.AddMilliseconds(1).ToString("O", CultureInfo.InvariantCulture));
        string to = Uri.EscapeDataString(_wholeSecond.AddDays(1).ToString("O", CultureInfo.InvariantCulture));

        List<AgendaItemResponse>? items =
            await client.GetFromJsonAsync<List<AgendaItemResponse>>(
                $"/api/calendar?from={from}&to={to}",
                Json.Options,
                Cancellation);

        Assert.NotNull(items);
        AgendaItemResponse item = Assert.Single(items);
        Assert.Equal(("Later call", _halfSecondLater), (item.Title, item.StartsAt));
    }

    private static void InsertApplication(string databasePath, string company, DateTimeOffset statusChangedAt)
    {
        using SqliteConnection connection = Open(databasePath);
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO applications
                (company, title, status, status_changed_at,
                 created_at, updated_at)
            VALUES (@company, 'Developer', 'bookmarked', @at, @at, @at)
            """;
        command.Parameters.AddWithValue("@company", company);
        command.Parameters.AddWithValue("@at", statusChangedAt);
        command.ExecuteNonQuery();
    }

    private static void InsertCall(string databasePath, long applicationId, string title, DateTimeOffset startsAt)
    {
        using SqliteConnection connection = Open(databasePath);
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO activities
                (application_id, kind, starts_at, title, created_at, updated_at)
            VALUES (@applicationId, 'phone', @at, @title, @at, @at)
            """;
        command.Parameters.AddWithValue("@applicationId", applicationId);
        command.Parameters.AddWithValue("@title", title);
        command.Parameters.AddWithValue("@at", startsAt);
        command.ExecuteNonQuery();
    }

    private static string TextThatMicrosoftDataSqliteWrites(DateTimeOffset value)
    {
        using var connection = new SqliteConnection("Data Source=:memory:");
        connection.Open();
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = "SELECT @value";
        command.Parameters.AddWithValue("@value", value);
        return (string)command.ExecuteScalar()!;
    }

    private static string ReadText(string databasePath, string sql)
    {
        using SqliteConnection connection = Open(databasePath);
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = sql;
        return (string)command.ExecuteScalar()!;
    }

    private static SqliteConnection Open(string databasePath)
    {
        var connection = new SqliteConnection($"Data Source={databasePath};Pooling=False");
        connection.Open();
        return connection;
    }
}
