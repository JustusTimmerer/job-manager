using System.Text.Json;
using JobManager.Application;
using JobManager.Application.Desktop;
using JobManager.Application.Queries;
using JobManager.Desktop;
using JobManager.Domain.UserBoundary;
using JobManager.Infrastructure;
using JobManager.Infrastructure.Configuration;
using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Console;
using Microsoft.Extensions.Options;

namespace JobManager;

// The window program starts this server with JOBMANAGER_WINDOW_CHANNEL=stdio.
// Started without it, the server runs alone, for the UI tests.
internal static partial class Program
{
    private const string WindowChannelVariable = "JOBMANAGER_WINDOW_CHANNEL";
    private static readonly TimeSpan _themeAnswerWait = TimeSpan.FromSeconds(3);

    private static int Main(string[] args)
    {
        WindowChannel? channel = OpenWindowChannel();
        var windowRelay = new WindowRelay();
        WebApplication api;
        AppOptions options;
        try
        {
            api = BuildApi(args, windowRelay, channel is not null);
            options = api.Services.GetRequiredService<IOptions<AppOptions>>().Value;
        }
        catch (Exception exception)
        {
            return Fail(channel, $"Job Manager could not start.\n\n{exception.Message}");
        }

        string? theme;
        try
        {
            if (api.Services
                .GetRequiredService<IConnectionOwners>()
                .IsHeldByOtherUser(options.Port))
            {
                return Fail(channel, PortHeldMessage(options.Port));
            }

            api.Services.MigrateJobManagerDatabase(includeSampleApplication: channel is not null);
            theme = ReadTheme(api.Services);
            api.StartAsync().GetAwaiter().GetResult();
        }
        catch (Exception exception)
        {
            return Fail(channel, $"Job Manager could not start.\n\n{exception.Message}");
        }

        if (channel is not null)
        {
            StorageOptions storage = api.Services
                .GetRequiredService<IOptions<StorageOptions>>()
                .Value;
            channel.SendReady(
                options.UIUrl,
                Path.Combine(storage.DataDirectory, "WebView"),
                theme,
                options.WindowKey);
            windowRelay.Attach(channel, () => ReadTheme(api.Services));
            channel.Listen(
                api.Services.GetRequiredService<ILogger<WindowChannel>>(),
                api.Lifetime.StopApplication);
        }

        api.WaitForShutdown();
        return 0;
    }

    // Standard output carries the messages for the window, so the console
    // log and every other write to the console go to standard error.
    private static WindowChannel? OpenWindowChannel()
    {
        if (Environment.GetEnvironmentVariable(WindowChannelVariable) != "stdio")
        {
            return null;
        }

        var toWindow = new StreamWriter(Console.OpenStandardOutput());
        Console.SetOut(Console.Error);
        return new WindowChannel(Console.In, toWindow, _themeAnswerWait);
    }

    private static WebApplication BuildApi(
        string[] args,
        WindowRelay windowRelay,
        bool hasWindowChannel)
    {
        WebApplicationBuilder builder = WebApplication.CreateBuilder(new WebApplicationOptions
        {
            Args = args,
            ContentRootPath = AppContext.BaseDirectory,
        });
        builder.Host.UseDefaultServiceProvider(provider =>
        {
            provider.ValidateScopes = true;
            provider.ValidateOnBuild = true;
        });
        if (hasWindowChannel)
        {
            builder.Services.Configure<ConsoleLoggerOptions>(console =>
                console.LogToStandardErrorThreshold = LogLevel.Trace);
        }

        builder.Services.AddSingleton<IDesktopWindow>(windowRelay);
        builder.Services.AddJobManagerInfrastructure();
        builder.Services.AddJobManagerApplication();

        WebApplication api = builder.Build();
        api.UseJobManagerApi();
        return api;
    }

    // The theme only dresses the window. An import can bring a theme that is
    // not JSON, and the window must still open, so that Settings can import a
    // clean copy. So this is a containment boundary: the window then follows
    // the system.
    private static string? ReadTheme(IServiceProvider services)
    {
        try
        {
            using IServiceScope scope = services.CreateScope();
            SettingQuery settings =
                scope.ServiceProvider.GetRequiredService<SettingQuery>();
            JsonElement? theme = settings
                .ExecuteAsync(WindowRelay.ThemeSettingKey, CancellationToken.None)
                .GetAwaiter()
                .GetResult();
            return theme is { ValueKind: JsonValueKind.String } value
                ? value.GetString()
                : null;
        }
        catch (Exception exception)
        {
            LogThemeUnreadable(
                services
                    .GetRequiredService<ILoggerFactory>()
                    .CreateLogger(typeof(Program)),
                exception);
            return null;
        }
    }

    [LoggerMessage(
        LogLevel.Error,
        "The theme setting could not be read, so the window follows the "
            + "system theme.")]
    private static partial void LogThemeUnreadable(
        ILogger logger,
        Exception exception);

    // A process that the app cannot open counts as another user's, so the
    // holder can also be a system program.
    private static string PortHeldMessage(int port) =>
        OperatingSystem.IsWindows()
            ? $"Another Windows account or a system program uses port {port}. "
                + "This can be Job Manager of another Windows user. Only one "
                + "Windows user can run Job Manager at a time."
            : $"Another account or a system program uses port {port}. This "
                + "can be Job Manager of another user. Only one user can run "
                + "Job Manager at a time.";

    // The window program shows the message. A server without one writes it to
    // standard error.
    private static int Fail(WindowChannel? channel, string message)
    {
        if (channel is null)
        {
            Console.Error.WriteLine(message);
        }
        else
        {
            channel.SendFailed(message);
        }

        return 1;
    }
}
