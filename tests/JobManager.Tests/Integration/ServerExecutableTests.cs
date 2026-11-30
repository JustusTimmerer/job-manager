using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using JobManager.Infrastructure.Migrations;
using JobManager.Tests.Support;

namespace JobManager.Tests.Integration;

public sealed class ServerExecutableTests : IAsyncDisposable
{
    private const string Port = "47994";
    private const string Address = "http://127.0.0.1:" + Port;
    private const string WindowKey = "5D1C7B2E9A0F48E3B6C4D2A1F0E9B8C7";

    private static readonly TimeSpan _startWait = TimeSpan.FromSeconds(60);

    private readonly string _files = Path.Combine(
        Path.GetTempPath(),
        "jobmanager-tests",
        Guid.NewGuid().ToString("N"));

    private readonly ConcurrentQueue<string> _serverErrors = new();

    public ValueTask DisposeAsync()
    {
        if (Directory.Exists(_files))
        {
            Directory.Delete(_files, recursive: true);
        }

        return ValueTask.CompletedTask;
    }

    private static CancellationToken Cancellation =>
        TestContext.Current.CancellationToken;

    [Fact]
    public async Task Start_NewDesktopDatabase_OffersOneSampleThatStaysDeleted()
    {
        using var client = new HttpClient { BaseAddress = new Uri(Address) };
        using (Process first = Start(_files))
        {
            try
            {
                Assert.Equal("ready", (string?)((await ReadMessageAsync(first))["type"]));
                JsonArray? applications = await client.GetFromJsonAsync<JsonArray>("/api/applications", Cancellation);
                JsonNode? sample = Assert.Single(applications!);
                Assert.Equal("Product Designer (sample)", (string?)sample!["title"]);
                long id = (long)sample["id"]!;
                using HttpResponseMessage deletion = await client.DeleteAsync($"/api/applications/{id}", Cancellation);
                Assert.Equal(HttpStatusCode.NoContent, deletion.StatusCode);
            }
            finally
            {
                await StopAsync(first);
            }
        }

        using Process restarted = Start(_files);
        try
        {
            Assert.Equal("ready", (string?)((await ReadMessageAsync(restarted))["type"]));
            Assert.Empty((await client.GetFromJsonAsync<JsonArray>("/api/applications", Cancellation))!);
        }
        finally
        {
            await StopAsync(restarted);
        }
    }

    [Fact]
    public async Task Start_ThemeIsNoJson_OpensAndRestoresACleanExport()
    {
        int version = DatabaseMigrator.ShippedMigrations.Count;
        string broken = DatabaseFiles.Create(
            _files,
            version,
            """
            INSERT INTO settings (key, value, updated_at)
            VALUES ('theme', 'not-json', '2026-10-01 09:00:00+00:00');
            """);
        string clean = DatabaseFiles.Create(
            _files,
            version,
            """
            INSERT INTO settings (key, value, updated_at)
            VALUES ('theme', '"dark"', '2026-10-01 09:00:00+00:00');
            """);
        using Process server = Start(Path.GetDirectoryName(broken)!);
        try
        {
            JsonObject first = await ReadMessageAsync(server);
            Assert.True(
                (string?)first["type"] == "ready",
                $"The server sent {first.ToJsonString()}. "
                    + string.Join(Environment.NewLine, _serverErrors));
            Assert.Null(first["theme"]);
            Task window = AnswerThemesAsTheWindowAsync(server);

            using var client =
                new HttpClient { BaseAddress = new Uri(Address) };
            client.DefaultRequestHeaders.Add("Origin", Address);
            client.DefaultRequestHeaders.Add("X-Window-Key", WindowKey);
            using (HttpResponseMessage unreadable =
                await client.GetAsync("/api/settings", Cancellation))
            {
                Assert.Equal(
                    HttpStatusCode.InternalServerError,
                    unreadable.StatusCode);
            }

            using var content = new ByteArrayContent(
                await File.ReadAllBytesAsync(clean, Cancellation));
            using HttpResponseMessage restored = await client.PostAsync(
                "/api/database-imports",
                content,
                Cancellation);

            Assert.Equal(HttpStatusCode.NoContent, restored.StatusCode);
            Dictionary<string, JsonElement>? settings =
                await client.GetFromJsonAsync<Dictionary<string, JsonElement>>(
                    "/api/settings",
                    Cancellation);
            Assert.Equal("\"dark\"", settings!["theme"].GetRawText());
            server.StandardInput.Close();
            await window.WaitAsync(_startWait, Cancellation);
        }
        finally
        {
            await StopAsync(server);
            SqlitePools.Clear(broken);
            SqlitePools.Clear(clean);
        }
    }

    private Process Start(string dataDirectory)
    {
        string host = Environment.GetEnvironmentVariable("DOTNET_HOST_PATH")
            ?? "dotnet";
        var start = new ProcessStartInfo(
            host,
            [Path.Combine(AppContext.BaseDirectory, "JobManager.Server.dll")])
        {
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            WorkingDirectory = AppContext.BaseDirectory,
        };
        start.Environment["JOBMANAGER_DATA_DIR"] = dataDirectory;
        start.Environment["JOBMANAGER_PORT"] = Port;
        start.Environment["JOBMANAGER_WINDOW_CHANNEL"] = "stdio";
        start.Environment["JOBMANAGER_WINDOW_KEY"] = WindowKey;
        start.Environment.Remove("JOBMANAGER_UI_URL");
        Process server = Process.Start(start)
            ?? throw new InvalidOperationException("The server did not start.");
        server.ErrorDataReceived += (_, line) =>
        {
            if (line.Data is not null)
            {
                _serverErrors.Enqueue(line.Data);
            }
        };
        server.BeginErrorReadLine();
        return server;
    }

    private static async Task<JsonObject> ReadMessageAsync(Process server)
    {
        using var timeout =
            CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
        timeout.CancelAfter(_startWait);
        while (await server.StandardOutput.ReadLineAsync(timeout.Token)
            is { } line)
        {
            if (JsonNode.Parse(line) is JsonObject message)
            {
                return message;
            }
        }

        throw new InvalidOperationException(
            "The server ended without a message.");
    }

    private static async Task AnswerThemesAsTheWindowAsync(Process server)
    {
        while (await server.StandardOutput.ReadLineAsync(Cancellation)
            is { } line)
        {
            if (JsonNode.Parse(line) is JsonObject { } message
                && (string?)message["type"] == "theme")
            {
                var answer = new JsonObject
                {
                    ["type"] = "systemDark",
                    ["id"] = message["id"]?.DeepClone(),
                    ["value"] = null,
                };
                await server.StandardInput.WriteLineAsync(
                    answer.ToJsonString());
                await server.StandardInput.FlushAsync(Cancellation);
            }
        }
    }

    private static async Task StopAsync(Process server)
    {
        if (server.HasExited)
        {
            return;
        }

        using var timeout =
            new CancellationTokenSource(TimeSpan.FromSeconds(15));
        try
        {
            server.StandardInput.Close();
            await server.WaitForExitAsync(timeout.Token);
        }
        finally
        {
            if (!server.HasExited)
            {
                server.Kill(entireProcessTree: true);
            }
        }
    }
}
