using JobManager.Domain.Activities;
using JobManager.Domain.Applications;
using JobManager.Domain.Database;
using JobManager.Domain.Desktop;
using JobManager.Domain.Mail;
using JobManager.Domain.SeedWork;
using JobManager.Domain.Settings;
using JobManager.Domain.UserBoundary;
using JobManager.Infrastructure.Configuration;
using JobManager.Infrastructure.Connections;
using JobManager.Infrastructure.Extension;
using JobManager.Infrastructure.Mail;
using JobManager.Infrastructure.Migrations;
using JobManager.Infrastructure.Outlook;
using JobManager.Infrastructure.Repositories;
using JobManager.Infrastructure.Shell;
using JobManager.Infrastructure.Transfers;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JobManager.Infrastructure;

public static class InfrastructureRegistration
{
    private const string DataDirectoryVariable = "JOBMANAGER_DATA_DIR";

    public static IServiceCollection AddJobManagerInfrastructure(this IServiceCollection services)
    {
        // Only an unset variable means the real data folder. A blank one is
        // refused.
        services.AddOptions<StorageOptions>()
            .Configure<IConfiguration>((options, configuration) =>
            {
                if (configuration[DataDirectoryVariable] is { } dataDirectory)
                {
                    options.DataDirectory = dataDirectory;
                }
            })
            .Validate(
                options => !string.IsNullOrWhiteSpace(options.DataDirectory),
                $"{DataDirectoryVariable} must name a folder. "
                    + "Remove the variable to use the default folder.")
            .ValidateOnStart();
        // The one exception handler logs each failure once, so EF Core does not
        // log it as well. Each statement goes to Debug too, so they do not
        // flood the log.
        services.AddDbContext<JobManagerDbContext>((provider, options) =>
            options
                .UseSqlite(provider
                    .GetRequiredService<IOptions<StorageOptions>>()
                    .Value
                    .ConnectionString)
                .ConfigureWarnings(warnings => warnings.Log(
                    (RelationalEventId.CommandError, LogLevel.Debug),
                    (CoreEventId.SaveChangesFailed, LogLevel.Debug),
                    (CoreEventId.QueryIterationFailed, LogLevel.Debug),
                    (RelationalEventId.CommandExecuted, LogLevel.Debug),
                    (CoreEventId.ContextInitialized, LogLevel.Debug))));
        services.TryAddSingleton(TimeProvider.System);
        services.AddScoped<DatabaseMigrator>();
        services.AddScoped<IDatabaseTransfer, DatabaseTransfer>();
        services.AddScoped<IJobApplicationRepository, JobApplicationRepository>();
        services.AddScoped<IActivityRepository, ActivityRepository>();
        services.AddScoped<ISettingRepository, SettingRepository>();
        services.AddScoped<IUnitOfWork, UnitOfWork>();
        services.AddSingleton<IMailFileReader, MailParser>();
        services.AddSingleton<IDesktopShell, DesktopShell>();
        services.AddSingleton<IConnectionOwners, ConnectionOwners>();
        services.AddSingleton<IExtensionCopy>(
            new ExtensionCopy(ExtensionCopy.DefaultDirectory()));
        services.AddSingleton<IOutlookAddinRegistration>(
            new OutlookAddinRegistration(
                userKeyPrefix: string.Empty,
                machineKeyPrefix: null));
        return services;
    }

    public static void MigrateJobManagerDatabase(
        this IServiceProvider services,
        bool includeSampleApplication = false)
    {
        using IServiceScope scope = services.CreateScope();
        scope.ServiceProvider.GetRequiredService<DatabaseMigrator>().Migrate(includeSampleApplication);
    }
}
