using JobManager.Application;
using JobManager.Application.Desktop;
using JobManager.Domain.Desktop;
using JobManager.Domain.UserBoundary;
using JobManager.Infrastructure.Extension;
using JobManager.Tests.Integration.Support.Doubles;
using JobManager.Tests.Support;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace JobManager.Tests.Integration.Support;

public sealed class JobManagerFactory
    : WebApplicationFactory<JobManager.Application.Program>
{
    public const string Port = "47990";

    private readonly Dictionary<string, string?> _settings = new(StringComparer.Ordinal)
    {
        ["JOBMANAGER_PORT"] = Port,
        ["JOBMANAGER_UI_URL"] = null,
    };

    private readonly List<Action<IServiceCollection>> _services = [];

    private TimeProvider? _clock;

    public JobManagerFactory()
    {
        DataDirectory = Path.Combine(Path.GetTempPath(), "jobmanager-tests", Guid.NewGuid().ToString("N"));
        string realDataDirectory = Path.Combine(
            Environment.GetFolderPath(
                Environment.SpecialFolder.LocalApplicationData),
            "JobManager");
        if (Path.GetFullPath(DataDirectory)
            .StartsWith(
                Path.GetFullPath(realDataDirectory),
                StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("The tests must never use the real data folder.");
        }

        _settings["JOBMANAGER_DATA_DIR"] = DataDirectory;
    }

    public string DataDirectory { get; }

    public string DatabasePath => Path.Combine(DataDirectory, "jobs.db");

    public RecordingWindow Window { get; } = new();

    public RecordingLoggerProvider Logs { get; } = new();

    public RecordingDesktopShell Shell { get; } = new();

    public FixedConnectionOwners Owners { get; } = new();

    public RecordingOutlookAddinRegistration OutlookAddin { get; } = new();

    public JobManagerFactory WithSetting(string key, string? value)
    {
        _settings[key] = value;
        return this;
    }

    public JobManagerFactory WithServices(Action<IServiceCollection> configure)
    {
        _services.Add(configure);
        return this;
    }

    public JobManagerFactory WithClock(TimeProvider clock)
    {
        _clock = clock;
        return this;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(Environments.Production);
        foreach ((string key, string? value) in _settings)
        {
            builder.UseSetting(key, value);
        }

        builder.ConfigureLogging(logging =>
        {
            logging.ClearProviders();
            logging.AddProvider(Logs);
        });
        builder.ConfigureTestServices(services =>
        {
            services.AddSingleton<IDesktopWindow>(Window);
            services.AddSingleton<IDesktopShell>(Shell);
            services.AddSingleton<IConnectionOwners>(Owners);
            services.AddSingleton<IStartupFilter, LoopbackClient>();
            services.AddSingleton<IOutlookAddinRegistration>(OutlookAddin);

            // No test writes into the Documents folder of the user who runs it.
            services.AddSingleton<IExtensionCopy>(new ExtensionCopy(null));
            if (_clock is not null)
            {
                services.AddSingleton(_clock);
            }

            foreach (Action<IServiceCollection> configure in _services)
            {
                configure(services);
            }
        });
    }

    public override async ValueTask DisposeAsync()
    {
        await base.DisposeAsync();
        WriteProblemsToTestOutput();
        SqlitePools.Clear(DatabasePath);
        if (Directory.Exists(DataDirectory))
        {
            Directory.Delete(DataDirectory, recursive: true);
        }
    }

    private void WriteProblemsToTestOutput()
    {
        ITestOutputHelper? output = TestContext.Current.TestOutputHelper;
        if (output is null)
        {
            return;
        }

        foreach (LogEntry entry in Logs.Entries.Where(entry => entry.Level >= LogLevel.Warning))
        {
            output.WriteLine($"{entry.At:HH:mm:ss.fff} {entry.Level} {entry.Category}: {entry.Message}");
            if (entry.Exception is not null)
            {
                output.WriteLine(entry.Exception.ToString());
            }
        }
    }
}
