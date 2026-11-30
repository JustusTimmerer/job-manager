using System.Net;
using JobManager.Application.Addins;
using JobManager.Application.Captures;
using JobManager.Application.Commands;
using JobManager.Application.Concurrency;
using JobManager.Application.Contracts;
using JobManager.Application.Desktop;
using JobManager.Application.Errors;
using JobManager.Application.Queries;
using JobManager.Application.SideWork;
using JobManager.Application.Validation;
using Microsoft.AspNetCore.HostFiltering;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;

namespace JobManager.Application;

public static class ApplicationRegistration
{
    public static IServiceCollection AddJobManagerApplication(this IServiceCollection services)
    {
        services.AddOptions<AppOptions>()
            .Configure<IConfiguration>((options, configuration) =>
            {
                if (AppOptions.TryReadPort(configuration["JOBMANAGER_PORT"], out int port))
                {
                    options.Port = port;
                }

                if (AppOptions.TryReadDevelopmentUIUrl(configuration["JOBMANAGER_UI_URL"], out Uri? uiUrl))
                {
                    options.DevelopmentUIUrl = uiUrl;
                }

                if (configuration["JOBMANAGER_WINDOW_KEY"] is { } windowKey)
                {
                    options.WindowKey = windowKey;
                }
            })
            .Validate<IConfiguration>(
                (_, configuration) =>
                    AppOptions.TryReadPort(
                        configuration["JOBMANAGER_PORT"],
                        out int _),
                "JOBMANAGER_PORT must be a port number from 1 to 65535.")
            .Validate<IConfiguration>(
                (_, configuration) =>
                    AppOptions.TryReadDevelopmentUIUrl(
                        configuration["JOBMANAGER_UI_URL"],
                        out Uri? _),
                "JOBMANAGER_UI_URL must be an absolute http or https URL.")
            .Validate(
                options => !string.IsNullOrWhiteSpace(options.WindowKey),
                "JOBMANAGER_WINDOW_KEY must not be blank. Remove the variable "
                    + "to get a new key at every start.")
            .ValidateOnStart();

        // The server is reachable from this computer only.
        services.AddOptions<KestrelServerOptions>()
            .Configure<IOptions<AppOptions>>((kestrel, app) =>
                kestrel.Listen(IPAddress.Loopback, app.Value.Port));

        // A request with any other Host header is refused, which blocks DNS
        // rebinding.
        services.Configure<HostFilteringOptions>(options =>
            options.AllowedHosts = ["localhost", "127.0.0.1"]);

        services.Configure<HostOptions>(host => host.ShutdownTimeout = TimeSpan.FromSeconds(2));
        services.ConfigureHttpJsonOptions(options => options.SerializerOptions.RespectNullableAnnotations = true);
        services.AddProblemDetails();
        services.AddExceptionHandler<ApiExceptionHandler>();

        // A request that cannot be read reaches the exception handler in every
        // environment, so its answer does not depend on the environment.
        services.Configure<RouteHandlerOptions>(options => options.ThrowOnBadRequest = true);
        services.AddSingleton<CaptureInbox>();
        services.AddSingleton<DatabaseGate>();
        services.AddScoped<ApplicationListQuery>();
        services.AddScoped<ApplicationDetailsQuery>();
        services.AddScoped<ActivityListQuery>();
        services.AddScoped<ActivityQuery>();
        services.AddScoped<ActivityHtmlQuery>();
        services.AddScoped<ActivityFileQuery>();
        services.AddScoped<CalendarQuery>();
        services.AddScoped<AgendaQuery>();
        services.AddScoped<SettingsQuery>();
        services.AddScoped<SettingQuery>();
        services.AddScoped<SettingKeysQuery>();
        services.AddScoped<MailCandidatesQuery>();
        services.AddScoped<EarlierMailsQuery>();
        services.AddScoped<ApplicationsWithMailQuery>();
        services.AddScoped<PendingMailDetailsQuery>();
        services.AddScoped<PendingMailQuery>();
        services.AddScoped<PendingMailListQuery>();
        services.AddScoped<CaptureEventsQuery>();
        services.AddScoped<InfoQuery>();
        services.AddScoped<OutlookAddinQuery>();
        services.AddScoped<DatabaseExportQuery>();
        services.AddScoped<CreateApplicationHandler>();
        services.AddScoped<UpdateApplicationHandler>();
        services.AddScoped<ChangeStatusHandler>();
        services.AddScoped<ChangeStageHandler>();
        services.AddScoped<DeleteApplicationHandler>();
        services.AddScoped<CreateActivityHandler>();
        services.AddScoped<UpdateActivityHandler>();
        services.AddScoped<SetActivityDoneHandler>();
        services.AddScoped<DeleteActivityHandler>();
        services.AddScoped<AttachMailHandler>();
        services.AddScoped<TakeMailHandler>();
        services.AddScoped<DiscardMailHandler>();
        services.AddScoped<ImportMailToApplicationHandler>();
        services.AddScoped<ImportPendingMailHandler>();
        services.AddScoped<SendCaptureHandler>();
        services.AddScoped<TakeCaptureHandler>();
        services.AddScoped<SaveSettingHandler>();
        services.AddScoped<ShowWindowHandler>();
        services.AddScoped<OpenLinkHandler>();
        services.AddScoped<OpenMailFileHandler>();
        services.AddScoped<SwitchOutlookAddinHandler>();
        services.AddScoped<ImportDatabaseHandler>();
        services.AddSingleton<IRequestValidator<ApplicationRequest>, ApplicationRequestValidator>();
        services.AddSingleton<IRequestValidator<StatusRequest>, StatusRequestValidator>();
        services.AddSingleton<IRequestValidator<StageRequest>, StageRequestValidator>();
        services.AddSingleton<IRequestValidator<CreateActivityRequest>, CreateActivityRequestValidator>();
        services.AddSingleton<IRequestValidator<UpdateActivityRequest>, UpdateActivityRequestValidator>();
        services.AddSingleton<IRequestValidator<AttachMailRequest>, AttachMailRequestValidator>();
        services.AddSingleton<IRequestValidator<OpenExternalRequest>, OpenExternalRequestValidator>();
        services.AddSingleton<IRequestValidator<SettingRequest>, SettingRequestValidator>();
        services.AddSingleton<IRequestValidator<MailImportRequest>, MailImportRequestValidator>();
        services.TryAddSingleton<IDesktopWindow, HeadlessWindow>();
        services.AddSingleton<WindowNotifications>();
        services.AddSingleton<OutlookAddin>();
        services.AddSingleton<ChromeExtension>();
        services.AddHostedService<ExtensionCopier>();
        return services;
    }
}
