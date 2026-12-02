using JobManager.Infrastructure;
using JobManager.Infrastructure.Configuration;
using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;

namespace JobManager.Application;

public sealed class Program
{
    private Program()
    {
    }

    public static async Task Main(string[] args)
    {
        WebApplicationBuilder builder = WebApplication.CreateBuilder(args);
        builder.Host.UseDefaultServiceProvider(provider =>
        {
            provider.ValidateScopes = true;
            provider.ValidateOnBuild = true;
        });
        builder.Services.AddJobManagerInfrastructure();
        builder.Services.AddJobManagerApplication();
        RefuseRealApp(builder.Services);

        WebApplication app = builder.Build();
        await app.Services.GetRequiredService<IAsyncStartupValidator>()
            .ValidateAsync(app.Lifetime.ApplicationStopping);
        app.Services.MigrateJobManagerDatabase();
        app.UseJobManagerApi();
        await app.RunAsync();
    }

    // This server runs beside the real app, for development and the tests. So
    // it never opens the real data or takes the port of the real app.
    internal static void RefuseRealApp(IServiceCollection services)
    {
        services.AddOptions<StorageOptions>()
            .Validate<IConfiguration>(
                (_, configuration) =>
                    configuration["JOBMANAGER_DATA_DIR"] is not null,
                "The server without a window needs JOBMANAGER_DATA_DIR, "
                    + "so that it never opens the real data.")
            .Validate(
                storage => !IsInRealDataFolder(storage.DataDirectory),
                "The server without a window needs a JOBMANAGER_DATA_DIR "
                    + "outside the folder of the real data.");
        services.AddOptions<AppOptions>().Validate(
            options => options.Port != AppOptions.DefaultPort,
            "The server without a window needs a JOBMANAGER_PORT other than "
                + $"{AppOptions.DefaultPort}, the port of the real app.");
    }

    // The case is ignored on every system, so a doubtful folder is refused.
    private static bool IsInRealDataFolder(string directory)
    {
        string real = FullPath(new StorageOptions().DataDirectory);
        string candidate = FullPath(directory);
        return candidate.Equals(real, StringComparison.OrdinalIgnoreCase)
            || candidate.StartsWith(
                real + Path.DirectorySeparatorChar,
                StringComparison.OrdinalIgnoreCase);
    }

    private static string FullPath(string directory) =>
        Path.TrimEndingDirectorySeparator(Path.GetFullPath(directory));
}
