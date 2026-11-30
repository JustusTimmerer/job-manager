using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using JobManager.Application.Concurrency;
using JobManager.Application.Contracts;
using JobManager.Domain.Applications;
using JobManager.Domain.Database;
using JobManager.Domain.SeedWork;
using JobManager.Domain.UserBoundary;
using JobManager.Infrastructure;
using JobManager.Infrastructure.Configuration;
using JobManager.Infrastructure.Migrations;
using JobManager.Infrastructure.Repositories;
using JobManager.Infrastructure.Transfers;
using JobManager.Tests.Integration.Support;
using JobManager.Tests.Integration.Support.Doubles;
using JobManager.Tests.Integration.Support.Races;
using JobManager.Tests.Support;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;

namespace JobManager.Tests.Integration;

public sealed class DatabaseEndpointsTests : IAsyncDisposable
{
    private const string Exports = "/api/database-exports";
    private const string Imports = "/api/database-imports";
    private const string GenerationHeader = "X-Database-Generation";

    private static readonly TimeSpan _shippedBusyTimeout =
        TimeSpan.FromSeconds(30);

    private static readonly int _shippedVersion =
        DatabaseMigrator.ShippedMigrations.Count;

    private readonly string _files = Path.Combine(
        Path.GetTempPath(),
        "jobmanager-tests",
        Guid.NewGuid().ToString("N"));

    private readonly List<JobManagerFactory> _factories = [];

    public async ValueTask DisposeAsync()
    {
        foreach (JobManagerFactory factory in _factories)
        {
            await factory.DisposeAsync();
        }

        if (Directory.Exists(_files))
        {
            Directory.Delete(_files, recursive: true);
        }
    }

    private static CancellationToken Cancellation =>
        TestContext.Current.CancellationToken;

    private string Transfers => Path.Combine(_files, "transfers");

    [Fact]
    public async Task ExportDatabase_WhileTheAppRuns_AnswersACompleteCopy()
    {
        HttpClient client = UIClient(new JobManagerFactory());
        await client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        await client.CreateApplicationAsync("Fabrikam AG", Cancellation);

        using HttpResponseMessage response =
            await client.PostAsync(Exports, null, Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(
            "application/vnd.sqlite3",
            response.Content.Headers.ContentType?.MediaType);
        string export = await SaveAsync(response);
        Assert.Equal("ok", DatabaseFiles.Scalar(export, "PRAGMA integrity_check"));
        Assert.Equal(
            (long)_shippedVersion,
            DatabaseFiles.Scalar(export, "PRAGMA user_version"));
        Assert.Equal(
            ["Contoso GmbH", "Fabrikam AG"],
            DatabaseFiles.Companies(export));
    }

    [Fact]
    public async Task ExportDatabase_WhileAnotherConnectionWrites_HoldsOnlyCommittedRows()
    {
        JobManagerFactory factory = Track(new JobManagerFactory());
        HttpClient client = factory.CreateClient().FromUI();
        await client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        using SqliteConnection writer = DatabaseFiles.Open(factory.DatabasePath);
        await using var transaction = (SqliteTransaction)
            await writer.BeginTransactionAsync(Cancellation);
        using (SqliteCommand insert = writer.CreateCommand())
        {
            insert.Transaction = transaction;
            insert.CommandText = DatabaseFiles.Application("Litware Inc");
            await insert.ExecuteNonQueryAsync(Cancellation);
        }

        using HttpResponseMessage response =
            await client.PostAsync(Exports, null, Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(
            ["Contoso GmbH"],
            DatabaseFiles.Companies(await SaveAsync(response)));
    }

    [Fact]
    public async Task ExportDatabase_AnswerSent_DeletesTheTemporaryCopy()
    {
        HttpClient client = Track(WithTransfers(_shippedBusyTimeout))
            .CreateClient().FromUI();

        using HttpResponseMessage response =
            await client.PostAsync(Exports, null, Cancellation);
        await response.Content.ReadAsByteArrayAsync(Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        await AssertEmptiedAsync(Transfers);
    }

    [Fact]
    public async Task ExportDatabase_WhileAnotherConnectionCommits_WaitsAndHoldsItsRows()
    {
        JobManagerFactory factory = Track(new JobManagerFactory());
        HttpClient client = factory.CreateClient().FromUI();
        await client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        using SqliteConnection writer = DatabaseFiles.Open(factory.DatabasePath);
        DatabaseFiles.Execute(writer, "BEGIN EXCLUSIVE");
        DatabaseFiles.Execute(writer, DatabaseFiles.Application("Litware Inc"));

        Task<HttpResponseMessage> export =
            client.PostAsync(Exports, null, Cancellation);
        await Task.Delay(TimeSpan.FromMilliseconds(500), Cancellation);
        bool waited = !export.IsCompleted;
        DatabaseFiles.Execute(writer, "COMMIT");
        using HttpResponseMessage response = await export;

        Assert.True(waited);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(
            ["Contoso GmbH", "Litware Inc"],
            DatabaseFiles.Companies(await SaveAsync(response)));
    }

    [Fact]
    public async Task ExportDatabase_DatabaseStaysLocked_FailsAndDeletesTheCopy()
    {
        JobManagerFactory factory = Track(
            WithTransfers(TimeSpan.FromMilliseconds(200)));
        HttpClient client = factory.CreateClient().FromUI();
        await client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        HttpResponseMessage response;
        using (SqliteConnection writer = DatabaseFiles.Open(factory.DatabasePath))
        {
            DatabaseFiles.Execute(writer, "BEGIN EXCLUSIVE");
            response = await client.PostAsync(Exports, null, Cancellation);
            DatabaseFiles.Execute(writer, "ROLLBACK");
        }

        using (response)
        {
            Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        }

        await AssertEmptiedAsync(Transfers);
    }

    [Fact]
    public async Task ImportDatabase_ExportOfAnotherInstance_ReplacesAllData()
    {
        HttpClient source = UIClient(new JobManagerFactory());
        long sourceId = (await source.CreateApplicationAsync(
            "Fabrikam AG",
            Cancellation)).Application.Id;
        await source.CreateActivityAsync(
            sourceId,
            new
            {
                kind = "note",
                title = "Call back",
                startsAt = "2030-01-15T10:00:00Z",
            },
            Cancellation);
        using (HttpResponseMessage saved = await source.PutAsJsonAsync(
            "/api/settings/theme",
            "dark",
            Cancellation))
        {
            Assert.Equal(HttpStatusCode.NoContent, saved.StatusCode);
        }

        byte[] export = await ExportAsync(source);
        HttpClient target = Track(WithTransfers(_shippedBusyTimeout))
            .CreateClient().FromUI();
        await target.CreateApplicationAsync("Contoso GmbH", Cancellation);
        await target.CreateApplicationAsync("Litware Inc", Cancellation);

        using HttpResponseMessage response =
            await ImportAsync(target, export);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        ApplicationResponse imported = Assert.Single(
            await target.GetFromJsonAsync<List<ApplicationResponse>>(
                "/api/applications",
                Json.Options,
                Cancellation) ?? []);
        Assert.Equal((sourceId, "Fabrikam AG"), (imported.Id, imported.Company));
        List<ActivityResponse>? activities =
            await target.GetFromJsonAsync<List<ActivityResponse>>(
                $"/api/applications/{sourceId}/activities",
                Json.Options,
                Cancellation);
        Assert.Equal("Call back", Assert.Single(activities ?? []).Title);
        Dictionary<string, JsonElement>? settings =
            await target.GetFromJsonAsync<Dictionary<string, JsonElement>>(
                "/api/settings",
                Cancellation);
        Assert.Equal("\"dark\"", settings!["theme"].GetRawText());
        await AssertEmptiedAsync(Transfers);
    }

    [Fact]
    public async Task ImportDatabase_ConnectionOfThePoolIsOpen_ItReadsTheNewRows()
    {
        JobManagerFactory factory = Track(new JobManagerFactory());
        HttpClient client = factory.CreateClient().FromUI();
        await client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG")
                + DatabaseFiles.Application("Litware Inc"));
        var pooled = new SqliteConnectionStringBuilder
        {
            DataSource = factory.DatabasePath,
            ForeignKeys = true,
        };
        await using var held = new SqliteConnection(pooled.ToString());
        await held.OpenAsync(Cancellation);
        Assert.Equal(
            1L,
            DatabaseFiles.Scalar(held, "SELECT count(*) FROM applications"));

        using HttpResponseMessage response =
            await ImportAsync(client, file);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(
            2L,
            DatabaseFiles.Scalar(held, "SELECT count(*) FROM applications"));
    }

    [Fact]
    public async Task ImportDatabase_OlderVersion_UpdatesItAndKeepsABackupOfIt()
    {
        var clock = new FakeTimeProvider(
            new DateTimeOffset(2026, 11, 30, 10, 15, 30, TimeSpan.Zero));
        JobManagerFactory factory = Track(
            WithTransfers(_shippedBusyTimeout).WithClock(clock));
        HttpClient client = factory.CreateClient().FromUI();
        await client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        const int olderVersion = 3;
        string file = DatabaseFiles.Create(
            _files,
            olderVersion,
            DatabaseFiles.Application("Fabrikam AG"));

        using HttpResponseMessage response =
            await ImportAsync(client, file);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        ApplicationResponse imported = Assert.Single(
            await client.GetFromJsonAsync<List<ApplicationResponse>>(
                "/api/applications",
                Json.Options,
                Cancellation) ?? []);
        Assert.Equal(("Fabrikam AG", "inprogress"), (imported.Company, imported.Status));
        Assert.Equal(
            (long)_shippedVersion,
            DatabaseFiles.Scalar(factory.DatabasePath, "PRAGMA user_version"));
        string backup = Path.Combine(
            factory.DataDirectory,
            "backups",
            $"jobs-v{olderVersion}-20261130-101530.db");
        Assert.Equal(
            (long)olderVersion,
            DatabaseFiles.Scalar(backup, "PRAGMA user_version"));
        Assert.Equal(["Fabrikam AG"], DatabaseFiles.Companies(backup));
        await AssertEmptiedAsync(Transfers);
    }

    [Fact]
    public async Task ImportDatabase_CurrentVersion_MakesNoBackup()
    {
        JobManagerFactory factory = Track(new JobManagerFactory());
        HttpClient client = factory.CreateClient().FromUI();
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG"));

        using HttpResponseMessage response =
            await ImportAsync(client, file);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.False(
            Directory.Exists(Path.Combine(factory.DataDirectory, "backups")));
    }

    [Fact]
    public async Task ImportDatabase_FileInWalMode_KeepsTheDatabaseInRollbackMode()
    {
        JobManagerFactory factory = Track(new JobManagerFactory());
        HttpClient client = factory.CreateClient().FromUI();
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG"));
        DatabaseFiles.Execute(file, "PRAGMA journal_mode = WAL");

        using HttpResponseMessage response =
            await ImportAsync(client, file);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(
            "delete",
            DatabaseFiles.Scalar(factory.DatabasePath, "PRAGMA journal_mode"));
        Assert.Equal(
            ["Fabrikam AG"],
            DatabaseFiles.Companies(factory.DatabasePath));
    }

    [Fact]
    public async Task ImportDatabase_UIListens_SendsTheNewGeneration()
    {
        HttpClient client = UIClient(new JobManagerFactory());
        string file = DatabaseFiles.Create(_files, _shippedVersion);
        using HttpResponseMessage events = await client.GetAsync(
            "/api/events",
            HttpCompletionOption.ResponseHeadersRead,
            Cancellation);
        using var reader = new StreamReader(
            await events.Content.ReadAsStreamAsync(Cancellation));
        string[] connected = await ReadEventAsync(reader);

        using HttpResponseMessage response = await ImportAsync(client, file);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        string[] replaced = await ReadEventAsync(reader);
        Assert.Equal(
            ["event: database", $"data: {await GenerationAsync(client)}"],
            replaced);
        Assert.Equal("event: database", connected[0]);
        Assert.NotEqual(connected[1], replaced[1]);
    }

    [Fact]
    public async Task Events_ReconnectAfterAnImport_NameTheNewDatabase()
    {
        HttpClient client = UIClient(new JobManagerFactory());
        string file = DatabaseFiles.Create(_files, _shippedVersion);
        string[] before = await FirstEventAsync(client);

        using (HttpResponseMessage response = await ImportAsync(client, file))
        {
            Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        }

        string[] after = await FirstEventAsync(client);
        Assert.Equal("event: database", before[0]);
        Assert.Equal(
            ["event: database", $"data: {await GenerationAsync(client)}"],
            after);
        Assert.NotEqual(before[1], after[1]);
    }

    [Fact]
    public async Task ChangeStatus_PageReadTheReplacedDatabase_IsRefusedAndChangesNothing()
    {
        JobManagerFactory factory = Track(WithTransfers(_shippedBusyTimeout));
        HttpClient client = factory.CreateClient().FromUI();
        long id = (await client.CreateApplicationAsync(
            "Contoso GmbH",
            Cancellation)).Application.Id;
        string read = await GenerationAsync(client);
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG", "bookmarked"));
        using (HttpResponseMessage imported = await ImportAsync(client, file))
        {
            Assert.Equal(HttpStatusCode.NoContent, imported.StatusCode);
        }

        using HttpResponseMessage response =
            await ChangeStatusAsync(client, id, "rejected", read);

        await response.AssertProblemAsync(
            HttpStatusCode.PreconditionFailed,
            DatabaseFailures.Replaced().Message,
            Cancellation);
        Assert.Equal(
            "bookmarked",
            DatabaseFiles.Scalar(
                factory.DatabasePath,
                $"SELECT status FROM applications WHERE id = {id}"));
    }

    [Fact]
    public async Task ChangeStatus_PageReadTheCurrentDatabase_IsServed()
    {
        HttpClient client = UIClient(new JobManagerFactory());
        long id = (await client.CreateApplicationAsync(
            "Contoso GmbH",
            Cancellation)).Application.Id;

        using HttpResponseMessage response = await ChangeStatusAsync(
            client,
            id,
            "rejected",
            await GenerationAsync(client));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task ImportDatabase_StatusChangeLoadedBefore_WaitsForItAndKeepsTheImportedRows()
    {
        var held = new FirstCallerGate();
        FirstCallerGate gate = OpenedGate();
        JobManagerFactory factory = Track(
            WithTransfers(_shippedBusyTimeout).WithServices(services =>
                services.AddScoped<IJobApplicationRepository>(provider =>
                    new GatedJobApplicationRepository(
                        new JobApplicationRepository(
                            provider.GetRequiredService<JobManagerDbContext>()),
                        gate))));
        HttpClient client = factory.CreateClient().FromUI();
        long id = (await client.CreateApplicationAsync(
            "Contoso GmbH",
            Cancellation)).Application.Id;
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG", "bookmarked"));
        gate = held;
        Task<HttpResponseMessage> change =
            ChangeStatusAsync(client, id, "rejected");
        await held.Reached.WaitAsync(Cancellation);

        Task<HttpResponseMessage> import = ImportAsync(client, file);
        await Task.Delay(TimeSpan.FromMilliseconds(500), Cancellation);
        Task<List<ApplicationResponse>?> listed =
            client.GetFromJsonAsync<List<ApplicationResponse>>(
                "/api/applications",
                Json.Options,
                Cancellation);
        await Task.Delay(TimeSpan.FromMilliseconds(200), Cancellation);
        bool importWaited = !import.IsCompleted;
        bool listWaited = !listed.IsCompleted;
        held.Open();
        using HttpResponseMessage changed = await change;
        using HttpResponseMessage imported = await import;

        Assert.True(importWaited);
        Assert.True(listWaited);
        Assert.Equal(HttpStatusCode.OK, changed.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, imported.StatusCode);
        ApplicationResponse after = Assert.Single(await listed ?? []);
        Assert.Equal(
            ("Fabrikam AG", "bookmarked"),
            (after.Company, after.Status));
    }

    [Fact]
    public async Task ImportDatabase_RequestDoesNotEnd_IsRefusedAsBusyAndKeepsTheDatabase()
    {
        var held = new FirstCallerGate();
        FirstCallerGate gate = OpenedGate();
        JobManagerFactory factory = Track(
            WithTransfers(_shippedBusyTimeout).WithServices(services =>
            {
                services.AddSingleton(
                    new DatabaseGate(TimeSpan.FromMilliseconds(300)));
                services.AddScoped<IJobApplicationRepository>(provider =>
                    new GatedJobApplicationRepository(
                        new JobApplicationRepository(
                            provider.GetRequiredService<JobManagerDbContext>()),
                        gate));
            }));
        HttpClient client = factory.CreateClient().FromUI();
        long id = (await client.CreateApplicationAsync(
            "Contoso GmbH",
            Cancellation)).Application.Id;
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG", "bookmarked"));
        gate = held;
        Task<HttpResponseMessage> change =
            ChangeStatusAsync(client, id, "rejected");
        await held.Reached.WaitAsync(Cancellation);

        using HttpResponseMessage response = await ImportAsync(client, file);
        held.Open();
        using HttpResponseMessage changed = await change;

        await response.AssertProblemAsync(
            HttpStatusCode.ServiceUnavailable,
            DatabaseFailures.Busy().Message,
            Cancellation);
        Assert.Equal(HttpStatusCode.OK, changed.StatusCode);
        Assert.Equal(
            ("Contoso GmbH", "rejected"),
            ((string?)DatabaseFiles.Scalar(
                factory.DatabasePath,
                $"SELECT company FROM applications WHERE id = {id}"),
            (string?)DatabaseFiles.Scalar(
                factory.DatabasePath,
                $"SELECT status FROM applications WHERE id = {id}")));
        await AssertEmptiedAsync(Transfers);
    }

    [Fact]
    public async Task ImportDatabase_PageReadTheReplacedDatabase_IsRefusedAndChangesNothing()
    {
        JobManagerFactory factory = Track(WithTransfers(_shippedBusyTimeout));
        HttpClient client = factory.CreateClient().FromUI();
        string read = await GenerationAsync(client);
        string first = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG", "bookmarked"));
        using (HttpResponseMessage imported = await ImportAsync(client, first))
        {
            Assert.Equal(HttpStatusCode.NoContent, imported.StatusCode);
        }

        string second = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Litware Inc", "bookmarked"));

        using HttpResponseMessage response =
            await ImportAsync(client, second, read);

        await response.AssertProblemAsync(
            HttpStatusCode.PreconditionFailed,
            DatabaseFailures.Replaced().Message,
            Cancellation);
        Assert.Equal(
            ["Fabrikam AG"],
            DatabaseFiles.Companies(factory.DatabasePath));
        await AssertEmptiedAsync(Transfers);
    }

    [Fact]
    public async Task ImportDatabase_WaitedBehindAnotherImport_IsRefusedAndKeepsTheOther()
    {
        JobManagerFactory factory = Track(WithTransfers(_shippedBusyTimeout));
        HttpClient client = factory.CreateClient().FromUI();
        string read = await GenerationAsync(client);
        string first = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG", "bookmarked"));
        string second = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Litware Inc", "bookmarked"));
        HttpResponseMessage firstResponse;
        HttpResponseMessage secondResponse;
        using (SqliteConnection writer = DatabaseFiles.Open(factory.DatabasePath))
        {
            DatabaseFiles.Execute(writer, "BEGIN IMMEDIATE");
            Task<HttpResponseMessage> firstImport =
                ImportAsync(client, first, read);
            await Task.Delay(TimeSpan.FromMilliseconds(300), Cancellation);
            Task<HttpResponseMessage> secondImport =
                ImportAsync(client, second, read);
            await Task.Delay(TimeSpan.FromMilliseconds(500), Cancellation);
            bool bothWaited =
                !firstImport.IsCompleted && !secondImport.IsCompleted;
            DatabaseFiles.Execute(writer, "ROLLBACK");
            firstResponse = await firstImport;
            secondResponse = await secondImport;
            Assert.True(bothWaited);
        }

        using (firstResponse)
        using (secondResponse)
        {
            Assert.Equal(HttpStatusCode.NoContent, firstResponse.StatusCode);
            await secondResponse.AssertProblemAsync(
                HttpStatusCode.PreconditionFailed,
                DatabaseFailures.Replaced().Message,
                Cancellation);
        }

        Assert.Equal(
            ["Fabrikam AG"],
            DatabaseFiles.Companies(factory.DatabasePath));
        await AssertEmptiedAsync(Transfers);
    }

    [Fact]
    public async Task ImportDatabase_CurrentSettingIsNoJson_RestoresTheCleanFile()
    {
        JobManagerFactory factory = Track(new JobManagerFactory());
        HttpClient client = factory.CreateClient().FromUI();
        using (HttpResponseMessage saved = await client.PutAsJsonAsync(
            "/api/settings/theme",
            "dark",
            Cancellation))
        {
            Assert.Equal(HttpStatusCode.NoContent, saved.StatusCode);
        }

        byte[] clean = await ExportAsync(client);
        string broken = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            """
            INSERT INTO settings (key, value, updated_at)
            VALUES ('theme', 'not-json', '2026-10-01 09:00:00+00:00');
            """);
        using (HttpResponseMessage imported = await ImportAsync(client, broken))
        {
            Assert.Equal(HttpStatusCode.NoContent, imported.StatusCode);
        }

        using HttpResponseMessage restored = await ImportAsync(client, clean);

        Assert.Equal(HttpStatusCode.NoContent, restored.StatusCode);
        Assert.Equal(
            "\"dark\"",
            DatabaseFiles.Scalar(
                factory.DatabasePath,
                "SELECT value FROM settings WHERE key = 'theme'"));
    }

    [Fact]
    public async Task ImportDatabase_SettingsChange_TellsTheWindowAboutEachOfThem()
    {
        JobManagerFactory factory = Track(new JobManagerFactory());
        HttpClient client = factory.CreateClient().FromUI();
        using (HttpResponseMessage saved = await client.PutAsJsonAsync(
            "/api/settings/preferredLocations",
            new[] { "Hamburg" },
            Cancellation))
        {
            Assert.Equal(HttpStatusCode.NoContent, saved.StatusCode);
        }

        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            """
            INSERT INTO settings (key, value, updated_at)
            VALUES ('theme', '"dark"', '2026-10-01 09:00:00+00:00');
            """);
        int before = factory.Window.ChangedSettings.Count;

        using HttpResponseMessage response = await ImportAsync(client, file);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(
            ["preferredLocations", "theme"],
            factory.Window.ChangedSettings
                .Skip(before)
                .Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task ImportDatabase_TextFile_IsRefusedAndKeepsTheDatabase()
    {
        HttpClient client = await ClientWithContosoAsync();

        using HttpResponseMessage response =
            await ImportAsync(client, "Applications: Contoso GmbH"u8.ToArray());

        await response.AssertProblemAsync(
            HttpStatusCode.UnprocessableEntity,
            DatabaseFailures.NotADatabase().Message,
            Cancellation);
        await AssertContosoOnlyAsync(client);
        await AssertEmptiedAsync(Transfers);
    }

    [Fact]
    public async Task ImportDatabase_EmptyFile_IsRefusedAndKeepsTheDatabase()
    {
        HttpClient client = await ClientWithContosoAsync();

        using HttpResponseMessage response = await ImportAsync(client, []);

        await response.AssertProblemAsync(
            HttpStatusCode.UnprocessableEntity,
            DatabaseFailures.NotADatabase().Message,
            Cancellation);
        await AssertContosoOnlyAsync(client);
    }

    [Fact]
    public async Task ImportDatabase_FileThatSqliteCannotRead_IsRefusedAsDamaged()
    {
        HttpClient client = await ClientWithContosoAsync();
        byte[] file = [.. "SQLite format 3\0"u8, .. Enumerable.Repeat((byte)0xA5, 4080)];

        using HttpResponseMessage response = await ImportAsync(client, file);

        await response.AssertProblemAsync(
            HttpStatusCode.UnprocessableEntity,
            DatabaseFailures.Damaged().Message,
            Cancellation);
        await AssertContosoOnlyAsync(client);
        await AssertEmptiedAsync(Transfers);
    }

    [Fact]
    public async Task ImportDatabase_DatabaseWithLostPages_IsRefusedAsDamaged()
    {
        HttpClient client = await ClientWithContosoAsync();
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG"));
        DatabaseFiles.Execute(
            file,
            """
            PRAGMA writable_schema = ON;
            DELETE FROM sqlite_schema WHERE name = 'ix_activities_starts_at';
            PRAGMA writable_schema = OFF;
            """);

        using HttpResponseMessage response =
            await ImportAsync(client, file);

        await response.AssertProblemAsync(
            HttpStatusCode.UnprocessableEntity,
            DatabaseFailures.Damaged().Message,
            Cancellation);
        await AssertContosoOnlyAsync(client);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(2)]
    public async Task ImportDatabase_DatabaseOfAnotherProgram_IsRefused(int version)
    {
        HttpClient client = await ClientWithContosoAsync();
        string file = Path.Combine(_files, "notes.db");
        Directory.CreateDirectory(_files);
        DatabaseFiles.Execute(
            file,
            $"CREATE TABLE notes (text TEXT); PRAGMA user_version = {version};");

        using HttpResponseMessage response =
            await ImportAsync(client, file);

        await response.AssertProblemAsync(
            HttpStatusCode.UnprocessableEntity,
            DatabaseFailures.OtherSchema().Message,
            Cancellation);
        await AssertContosoOnlyAsync(client);
    }

    [Fact]
    public async Task ImportDatabase_ChangedJobManagerTables_IsRefused()
    {
        HttpClient client = await ClientWithContosoAsync();
        string file = DatabaseFiles.Create(_files, _shippedVersion);
        DatabaseFiles.Execute(
            file,
            "ALTER TABLE applications ADD COLUMN rating INTEGER");

        using HttpResponseMessage response =
            await ImportAsync(client, file);

        await response.AssertProblemAsync(
            HttpStatusCode.UnprocessableEntity,
            DatabaseFailures.OtherSchema().Message,
            Cancellation);
        await AssertContosoOnlyAsync(client);
    }

    [Fact]
    public async Task ImportDatabase_NewerVersion_IsRefused()
    {
        HttpClient client = await ClientWithContosoAsync();
        string file = DatabaseFiles.Create(_files, _shippedVersion);
        DatabaseFiles.Execute(
            file,
            $"PRAGMA user_version = {_shippedVersion + 1}");

        using HttpResponseMessage response =
            await ImportAsync(client, file);

        await response.AssertProblemAsync(
            HttpStatusCode.UnprocessableEntity,
            DatabaseFailures.NewerVersion(_shippedVersion + 1, _shippedVersion)
                .Message,
            Cancellation);
        await AssertContosoOnlyAsync(client);
    }

    [Fact]
    public async Task ImportDatabase_EntryWithoutItsApplication_IsRefused()
    {
        HttpClient client = await ClientWithContosoAsync();
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            """
            INSERT INTO activities
                (application_id, kind, starts_at, title, created_at, updated_at)
            VALUES (
                999,
                'note',
                '2026-10-01 09:00:00+00:00',
                'Call back',
                '2026-10-01 09:00:00+00:00',
                '2026-10-01 09:00:00+00:00');
            """);

        using HttpResponseMessage response =
            await ImportAsync(client, file);

        await response.AssertProblemAsync(
            HttpStatusCode.UnprocessableEntity,
            DatabaseFailures.BrokenReferences().Message,
            Cancellation);
        await AssertContosoOnlyAsync(client);
    }

    [Fact]
    public async Task ImportDatabase_Refused_LogsTheRefusalAtInformation()
    {
        JobManagerFactory factory = Track(new JobManagerFactory());
        HttpClient client = factory.CreateClient().FromUI();

        using HttpResponseMessage response =
            await ImportAsync(client, "no database"u8.ToArray());

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        AssertLogged(
            factory,
            nameof(DatabaseFormatException),
            LogLevel.Information);
    }

    [Fact]
    public async Task ImportDatabase_UploadBreaksOff_KeepsTheDatabase()
    {
        JobManagerFactory factory = Track(WithTransfers(_shippedBusyTimeout));
        // The client follows redirects only with a body that it read whole.
        var withoutRedirects =
            new WebApplicationFactoryClientOptions { AllowAutoRedirect = false };
        HttpClient client = factory.CreateClient(withoutRedirects).FromUI();
        await client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG"));
        byte[] start = (await File.ReadAllBytesAsync(file, Cancellation))[..4096];

        var rest = new TaskCompletionSource();
        using var content = new StalledContent(start, rest.Task);
        using var connection =
            CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
        Task<HttpResponseMessage> upload =
            client.PostAsync(Imports, content, connection.Token);
        await AssertFilledAsync(Transfers);

        await connection.CancelAsync();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => upload);
        rest.SetResult();
        await AssertEmptiedAsync(Transfers);
        await AssertContosoOnlyAsync(client);
    }

    [Fact]
    public async Task ImportDatabase_UpdateOfTheFileFails_KeepsTheDatabase()
    {
        string[] migrations =
        [
            .. DatabaseMigrator.ShippedMigrations,
            "CREATE UNIQUE INDEX ux_applications_company ON applications(company);",
        ];
        JobManagerFactory factory = Track(
            WithTransfers(_shippedBusyTimeout).WithServices(services =>
                services.AddScoped(provider => new DatabaseMigrator(
                    provider.GetRequiredService<IOptions<StorageOptions>>(),
                    provider.GetRequiredService<TimeProvider>(),
                    migrations))));
        HttpClient client = factory.CreateClient().FromUI();
        await client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG")
                + DatabaseFiles.Application("Fabrikam AG"));

        using HttpResponseMessage response =
            await ImportAsync(client, file);

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        await AssertContosoOnlyAsync(client);
        Assert.Equal(
            (long)migrations.Length,
            DatabaseFiles.Scalar(factory.DatabasePath, "PRAGMA user_version"));
        await AssertEmptiedAsync(Transfers);
    }

    [Fact]
    public async Task ImportDatabase_DatabaseStaysBusy_FailsAndKeepsTheDatabase()
    {
        JobManagerFactory factory = Track(
            WithTransfers(TimeSpan.FromMilliseconds(200)));
        HttpClient client = factory.CreateClient().FromUI();
        await client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG"));
        HttpResponseMessage response;
        using (SqliteConnection writer = DatabaseFiles.Open(factory.DatabasePath))
        await using (var transaction = (SqliteTransaction)
            await writer.BeginTransactionAsync(Cancellation))
        {
            response = await ImportAsync(
                client,
                await File.ReadAllBytesAsync(file, Cancellation));
            await transaction.RollbackAsync(Cancellation);
        }

        using (response)
        {
            Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        }

        await AssertContosoOnlyAsync(client);
        await AssertEmptiedAsync(Transfers);
    }

    [Fact]
    public async Task ImportDatabase_WhileAnotherConnectionReads_WaitsAndThenReplaces()
    {
        JobManagerFactory factory = Track(new JobManagerFactory());
        HttpClient client = factory.CreateClient().FromUI();
        await client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG")
                + DatabaseFiles.Application("Litware Inc"));
        byte[] upload = await File.ReadAllBytesAsync(file, Cancellation);
        await using SqliteConnection reader = DatabaseFiles.Open(factory.DatabasePath);
        await using SqliteTransaction transaction =
            reader.BeginTransaction(deferred: true);
        await using SqliteCommand count = reader.CreateCommand();
        count.Transaction = transaction;
        count.CommandText = "SELECT count(*) FROM applications";
        Assert.Equal(1L, await count.ExecuteScalarAsync(Cancellation));

        Task<HttpResponseMessage> import = ImportAsync(client, upload);
        await Task.Delay(TimeSpan.FromMilliseconds(500), Cancellation);
        bool waited = !import.IsCompleted;
        object? seenMeanwhile = await count.ExecuteScalarAsync(Cancellation);
        await transaction.CommitAsync(Cancellation);
        using HttpResponseMessage response = await import;

        Assert.True(waited);
        Assert.Equal(1L, seenMeanwhile);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(
            ["Fabrikam AG", "Litware Inc"],
            DatabaseFiles.Companies(factory.DatabasePath));
    }

    [Theory]
    [InlineData(Exports, null)]
    [InlineData(Imports, null)]
    [InlineData(Exports, "")]
    [InlineData(Imports, "7E3F0C9A51B24D68A0E4C1B5F2D7936")]
    [InlineData(Exports, "7e3f0c9a51b24d68a0e4c1b5f2d7936e")]
    [InlineData(Imports, "0000000000000000000000000000000")]
    public async Task Transfer_UIOriginWithoutTheWindowKey_IsForbiddenAndKeepsTheDatabase(
        string route,
        string? key)
    {
        JobManagerFactory factory = Track(WithTransfers(_shippedBusyTimeout));
        HttpClient ui = factory.CreateClient().FromUI();
        await ui.CreateApplicationAsync("Contoso GmbH", Cancellation);
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG"));
        using HttpClient guessing = factory.CreateClient();
        guessing.DefaultRequestHeaders.Add("Origin", UIClients.Origin);
        if (key is not null)
        {
            guessing.DefaultRequestHeaders.Add("X-Window-Key", key);
        }

        using var content = new ByteArrayContent(
            await File.ReadAllBytesAsync(file, Cancellation));

        using HttpResponseMessage response = await guessing.PostAsync(
            route,
            route == Imports ? content : null,
            Cancellation);

        await response.AssertProblemAsync(
            HttpStatusCode.Forbidden,
            UserBoundaryFailures.NotTheUI().Message,
            Cancellation);
        await AssertContosoOnlyAsync(ui);
    }

    [Theory]
    [InlineData(Exports)]
    [InlineData(Imports)]
    public async Task Transfer_ServerWithoutAGivenKey_RefusesAKeyFromOutside(
        string route)
    {
        JobManagerFactory factory = Track(
            WithTransfers(_shippedBusyTimeout),
            withWindowKey: false);
        HttpClient client = factory.CreateClient().FromUI();
        string file = DatabaseFiles.Create(_files, _shippedVersion);
        using var content = new ByteArrayContent(
            await File.ReadAllBytesAsync(file, Cancellation));

        using HttpResponseMessage response = await client.PostAsync(
            route,
            route == Imports ? content : null,
            Cancellation);

        await response.AssertProblemAsync(
            HttpStatusCode.Forbidden,
            UserBoundaryFailures.NotTheUI().Message,
            Cancellation);
    }

    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    public async Task Startup_BlankWindowKey_IsRefused(string key)
    {
        await using JobManagerFactory factory = new JobManagerFactory()
            .WithSetting("JOBMANAGER_WINDOW_KEY", key);

        OptionsValidationException error =
            Assert.Throws<OptionsValidationException>(() => factory.CreateClient());

        Assert.Contains("JOBMANAGER_WINDOW_KEY", error.Message, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(Exports)]
    [InlineData(Imports)]
    public async Task Transfer_WithoutOrigin_IsForbiddenAndKeepsTheDatabase(
        string route)
    {
        JobManagerFactory factory = Track(WithTransfers(_shippedBusyTimeout));
        HttpClient ui = factory.CreateClient().FromUI();
        await ui.CreateApplicationAsync("Contoso GmbH", Cancellation);
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG"));
        using HttpClient program = factory.CreateClient();
        using var content = new ByteArrayContent(
            await File.ReadAllBytesAsync(file, Cancellation));

        using HttpResponseMessage response = await program.PostAsync(
            route,
            route == Imports ? content : null,
            Cancellation);

        await response.AssertProblemAsync(
            HttpStatusCode.Forbidden,
            UserBoundaryFailures.NotTheUI().Message,
            Cancellation);
        await AssertContosoOnlyAsync(ui);
    }

    [Theory]
    [InlineData(
        "DROP INDEX ix_activities_application; "
        + "CREATE UNIQUE INDEX ix_activities_application "
        + "ON activities(application_id, starts_at);")]
    [InlineData(
        "DROP INDEX ix_activities_starts_at; "
        + "CREATE INDEX ix_activities_starts_at "
        + "ON activities(starts_at DESC);")]
    [InlineData(
        "DROP INDEX ix_activities_starts_at; "
        + "CREATE INDEX ix_activities_starts_at ON activities(starts_at) "
        + "WHERE done = 0;")]
    [InlineData(
        "PRAGMA writable_schema = ON; "
        + "UPDATE sqlite_schema SET sql = replace(sql, 'TEXT NOT NULL,', "
        + "'TEXT NOT NULL CHECK (length(company) > 0),') "
        + "WHERE name = 'applications'; "
        + "PRAGMA writable_schema = RESET;")]
    public async Task ImportDatabase_ChangedConstraint_IsRefused(string change)
    {
        HttpClient client = await ClientWithContosoAsync();
        string file = DatabaseFiles.Create(_files, _shippedVersion);
        object? schemaBefore = SchemaText(file);
        DatabaseFiles.Execute(file, change);
        Assert.NotEqual(schemaBefore, SchemaText(file));
        Assert.Equal(
            "ok",
            DatabaseFiles.Scalar(file, "PRAGMA integrity_check"));

        using HttpResponseMessage response = await ImportAsync(client, file);

        await response.AssertProblemAsync(
            HttpStatusCode.UnprocessableEntity,
            DatabaseFailures.OtherSchema().Message,
            Cancellation);
        await AssertContosoOnlyAsync(client);
    }

    [Fact]
    public async Task ImportDatabase_SchemaWrittenWithOtherLineBreaks_IsImported()
    {
        HttpClient client = UIClient(new JobManagerFactory());
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG", "bookmarked"),
            migration => migration.ReplaceLineEndings("\n"));
        Assert.DoesNotContain(
            "\r",
            (string?)SchemaText(file) ?? string.Empty,
            StringComparison.Ordinal);

        using HttpResponseMessage response = await ImportAsync(client, file);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    [Theory]
    [InlineData(Exports, "https://evil.example")]
    [InlineData(Exports, "chrome-extension://abcdefghijklmnopabcdefghijklmnop")]
    [InlineData(Exports, "moz-extension://0b1d0b5e-9f1e-4c4e-9d55-7c3ad1f2e6a0")]
    [InlineData(Exports, "null")]
    [InlineData(Imports, "https://evil.example")]
    [InlineData(Imports, "chrome-extension://abcdefghijklmnopabcdefghijklmnop")]
    [InlineData(Imports, "moz-extension://0b1d0b5e-9f1e-4c4e-9d55-7c3ad1f2e6a0")]
    [InlineData(Imports, "null")]
    public async Task Transfer_ForeignOrigin_IsForbiddenAndKeepsTheDatabase(
        string route,
        string origin)
    {
        HttpClient client = await ClientWithContosoAsync();
        string file = DatabaseFiles.Create(
            _files,
            _shippedVersion,
            DatabaseFiles.Application("Fabrikam AG"));

        using HttpResponseMessage response = await SendWithOriginAsync(
            client,
            route,
            origin,
            await File.ReadAllBytesAsync(file, Cancellation));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.NotEqual(
            "application/vnd.sqlite3",
            response.Content.Headers.ContentType?.MediaType);
        await AssertContosoOnlyAsync(client);
    }

    [Theory]
    [InlineData(Exports, HttpStatusCode.OK)]
    [InlineData(Imports, HttpStatusCode.NoContent)]
    public async Task Transfer_UIOrigin_IsAllowed(
        string route,
        HttpStatusCode expected)
    {
        HttpClient client = UIClient(new JobManagerFactory());
        string file = DatabaseFiles.Create(_files, _shippedVersion);

        using HttpResponseMessage response = await SendWithOriginAsync(
            client,
            route,
            "http://127.0.0.1:" + JobManagerFactory.Port,
            await File.ReadAllBytesAsync(file, Cancellation));

        Assert.Equal(expected, response.StatusCode);
    }

    private HttpClient UIClient(JobManagerFactory factory) =>
        Track(factory).CreateClient().FromUI();

    private static FirstCallerGate OpenedGate()
    {
        var gate = new FirstCallerGate();
        gate.Open();
        return gate;
    }

    private static object? SchemaText(string file) =>
        DatabaseFiles.Scalar(
            file,
            "SELECT group_concat(sql, ';') FROM sqlite_schema");

    private static async Task<string> GenerationAsync(HttpClient client)
    {
        using HttpResponseMessage response =
            await client.GetAsync("/api/info", Cancellation);
        return Assert.Single(response.Headers.GetValues(GenerationHeader));
    }

    private static async Task<HttpResponseMessage> ChangeStatusAsync(
        HttpClient client,
        long id,
        string status,
        string? generation = null)
    {
        using var request = new HttpRequestMessage(
            HttpMethod.Put,
            $"/api/applications/{id}/status")
        {
            Content = JsonContent.Create(new { status }),
        };
        if (generation is not null)
        {
            request.Headers.Add(GenerationHeader, generation);
        }

        return await client.SendAsync(request, Cancellation);
    }

    private static async Task<string[]> FirstEventAsync(HttpClient client)
    {
        using HttpResponseMessage events = await client.GetAsync(
            "/api/events",
            HttpCompletionOption.ResponseHeadersRead,
            Cancellation);
        using var reader = new StreamReader(
            await events.Content.ReadAsStreamAsync(Cancellation));
        return await ReadEventAsync(reader);
    }

    private JobManagerFactory Track(
        JobManagerFactory factory,
        bool withWindowKey = true)
    {
        _factories.Add(factory);
        return withWindowKey
            ? factory.WithSetting("JOBMANAGER_WINDOW_KEY", UIClients.WindowKey)
            : factory;
    }

    private JobManagerFactory WithTransfers(TimeSpan busyTimeout)
    {
        Directory.CreateDirectory(Transfers);
        return new JobManagerFactory().WithServices(services =>
            services.AddScoped<IDatabaseTransfer>(provider =>
                new DatabaseTransfer(
                    provider.GetRequiredService<IOptions<StorageOptions>>(),
                    provider.GetRequiredService<DatabaseMigrator>(),
                    Transfers,
                    busyTimeout)));
    }

    private async Task<HttpClient> ClientWithContosoAsync()
    {
        HttpClient client = Track(WithTransfers(_shippedBusyTimeout))
            .CreateClient().FromUI();
        await client.CreateApplicationAsync("Contoso GmbH", Cancellation);
        return client;
    }

    private static async Task AssertContosoOnlyAsync(HttpClient client)
    {
        List<ApplicationResponse>? applications =
            await client.GetFromJsonAsync<List<ApplicationResponse>>(
                "/api/applications",
                Json.Options,
                Cancellation);
        Assert.Equal(
            ["Contoso GmbH"],
            (applications ?? []).Select(application => application.Company));
    }

    // The server finishes a request after the client has its answer or has
    // given up on it.
    private static Task AssertEmptiedAsync(string folder) =>
        WaitUntilAsync(() => !Directory.EnumerateFileSystemEntries(folder).Any());

    private static Task AssertFilledAsync(string folder) =>
        WaitUntilAsync(() => Directory.EnumerateFileSystemEntries(folder).Any());

    private static async Task WaitUntilAsync(Func<bool> condition)
    {
        using var timeout =
            CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
        timeout.CancelAfter(TimeSpan.FromSeconds(10));
        while (!condition())
        {
            await Task.Delay(TimeSpan.FromMilliseconds(50), timeout.Token);
        }
    }

    private static void AssertLogged(
        JobManagerFactory factory,
        string exceptionType,
        LogLevel level) =>
        Assert.Contains(
            factory.Logs.Entries,
            entry => entry.Message.Contains(exceptionType, StringComparison.Ordinal)
                && entry.Level == level);

    private static async Task<HttpResponseMessage> ImportAsync(
        HttpClient client,
        string file,
        string? generation = null) =>
        await ImportAsync(
            client,
            await File.ReadAllBytesAsync(file, Cancellation),
            generation);

    private static async Task<HttpResponseMessage> ImportAsync(
        HttpClient client,
        byte[] file,
        string? generation = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, Imports)
        {
            Content = new ByteArrayContent(file),
        };
        request.Content.Headers.ContentType = new("application/octet-stream");
        if (generation is not null)
        {
            request.Headers.Add(GenerationHeader, generation);
        }

        return await client.SendAsync(request, Cancellation);
    }

    private static async Task<byte[]> ExportAsync(HttpClient client)
    {
        using HttpResponseMessage response =
            await client.PostAsync(Exports, null, Cancellation);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadAsByteArrayAsync(Cancellation);
    }

    private static async Task<HttpResponseMessage> SendWithOriginAsync(
        HttpClient client,
        string route,
        string origin,
        byte[] file)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, route);
        if (route == Imports)
        {
            request.Content = new ByteArrayContent(file);
        }

        request.Headers.Add("Origin", origin);
        return await client.SendAsync(request, Cancellation);
    }

    private async Task<string> SaveAsync(HttpResponseMessage response)
    {
        Directory.CreateDirectory(_files);
        string filePath = Path.Combine(_files, $"{Guid.NewGuid():N}.db");
        await File.WriteAllBytesAsync(
            filePath,
            await response.Content.ReadAsByteArrayAsync(Cancellation),
            Cancellation);
        return filePath;
    }

    private static async Task<string[]> ReadEventAsync(StreamReader reader)
    {
        using var timeout =
            CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
        timeout.CancelAfter(TimeSpan.FromSeconds(10));
        var lines = new List<string>();
        while (await reader.ReadLineAsync(timeout.Token) is { } line)
        {
            if (line.Length == 0 && lines.Count > 0)
            {
                break;
            }

            if (line.Length > 0)
            {
                lines.Add(line);
            }
        }

        return [.. lines];
    }

    // An upload whose connection stops after the first bytes.
    private sealed class StalledContent(byte[] start, Task rest) : HttpContent
    {
        protected override async Task SerializeToStreamAsync(
            Stream stream,
            TransportContext? context)
        {
            await stream.WriteAsync(start);
            await stream.FlushAsync();
            await rest;
        }

        protected override bool TryComputeLength(out long length)
        {
            length = 0;
            return false;
        }
    }
}

public static class UIClients
{
    public const string Origin = "http://127.0.0.1:" + JobManagerFactory.Port;

    public const string WindowKey = "7E3F0C9A51B24D68A0E4C1B5F2D7936E";

    public static HttpClient FromUI(this HttpClient client)
    {
        client.DefaultRequestHeaders.Add("Origin", Origin);
        client.DefaultRequestHeaders.Add("X-Window-Key", WindowKey);
        return client;
    }
}
