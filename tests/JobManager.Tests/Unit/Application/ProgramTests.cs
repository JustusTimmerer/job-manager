using JobManager.Application;
using JobManager.Infrastructure;
using JobManager.Infrastructure.Configuration;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace JobManager.Tests.Unit.Application;

public sealed class ProgramTests
{
    private const string DataFolder = "C:/Temp/jobmanager-headless";

    [Fact]
    public void RefuseRealApp_NoDataFolder_RefusesTheStorageAndNamesTheSetting()
    {
        using ServiceProvider services = Compose(new() { ["JOBMANAGER_PORT"] = "47990" });

        OptionsValidationException error =
            Assert.Throws<OptionsValidationException>(
                () => services
                    .GetRequiredService<IOptions<StorageOptions>>()
                    .Value);

        Assert.Contains("JOBMANAGER_DATA_DIR", error.Message, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("")]
    [InlineData("/")]
    [InlineData("/backups")]
    public void RefuseRealApp_RealDataFolder_RefusesTheStorageAndNamesTheSetting(string suffix)
    {
        string realFolder = new StorageOptions().DataDirectory.ToUpperInvariant();
        using ServiceProvider services = Compose(new()
        {
            ["JOBMANAGER_DATA_DIR"] = realFolder + suffix,
            ["JOBMANAGER_PORT"] = "47990",
        });

        OptionsValidationException error =
            Assert.Throws<OptionsValidationException>(
                () => services
                    .GetRequiredService<IOptions<StorageOptions>>()
                    .Value);

        Assert.Contains("JOBMANAGER_DATA_DIR", error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void RefuseRealApp_SiblingOfTheRealDataFolder_UsesIt()
    {
        string sibling = new StorageOptions().DataDirectory + "Dev";
        using ServiceProvider services = Compose(new()
        {
            ["JOBMANAGER_DATA_DIR"] = sibling,
            ["JOBMANAGER_PORT"] = "47990",
        });

        Assert.Equal(sibling, services.GetRequiredService<IOptions<StorageOptions>>().Value.DataDirectory);
    }

    [Fact]
    public void RefuseRealApp_NoPort_RefusesThePortOfTheRealApp()
    {
        using ServiceProvider services = Compose(new() { ["JOBMANAGER_DATA_DIR"] = DataFolder });

        OptionsValidationException error =
            Assert.Throws<OptionsValidationException>(
                () => services
                    .GetRequiredService<IOptions<AppOptions>>()
                    .Value);

        Assert.Contains("JOBMANAGER_PORT", error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void RefuseRealApp_DataFolderAndOtherPort_UsesThem()
    {
        using ServiceProvider services = Compose(new()
        {
            ["JOBMANAGER_DATA_DIR"] = DataFolder,
            ["JOBMANAGER_PORT"] = "47990",
        });

        Assert.Equal(DataFolder, services.GetRequiredService<IOptions<StorageOptions>>().Value.DataDirectory);
        Assert.Equal(47990, services.GetRequiredService<IOptions<AppOptions>>().Value.Port);
    }

    private static ServiceProvider Compose(Dictionary<string, string?> settings)
    {
        IConfiguration configuration = new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
        IServiceCollection services = new ServiceCollection()
            .AddSingleton(configuration)
            .AddJobManagerInfrastructure()
            .AddJobManagerApplication();
        JobManager.Application.Program.RefuseRealApp(services);
        return services.BuildServiceProvider();
    }
}
