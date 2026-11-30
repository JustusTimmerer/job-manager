using JobManager.Infrastructure;
using JobManager.Infrastructure.Configuration;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace JobManager.Tests.Unit.Infrastructure;

public sealed class InfrastructureRegistrationTests
{
    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    public void AddJobManagerInfrastructure_BlankDataFolder_RefusesTheOptionsAndNamesTheSetting(string dataFolder)
    {
        using ServiceProvider services = Compose(dataFolder);

        OptionsValidationException error =
            Assert.Throws<OptionsValidationException>(
                () => services
                    .GetRequiredService<IOptions<StorageOptions>>()
                    .Value);

        Assert.Contains("JOBMANAGER_DATA_DIR", error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void AddJobManagerInfrastructure_DataFolderGiven_StoresTheDatabaseThere()
    {
        string dataFolder = Path.Combine(Path.GetTempPath(), "jobmanager-registration");
        using ServiceProvider services = Compose(dataFolder);

        StorageOptions storage = services.GetRequiredService<IOptions<StorageOptions>>().Value;

        Assert.Equal(Path.Combine(dataFolder, "jobs.db"), storage.DatabasePath);
    }

    private static ServiceProvider Compose(string dataFolder)
    {
        IConfiguration configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(
                new Dictionary<string, string?>
                {
                    ["JOBMANAGER_DATA_DIR"] = dataFolder,
                })
            .Build();
        return new ServiceCollection()
            .AddSingleton(configuration)
            .AddJobManagerInfrastructure()
            .BuildServiceProvider();
    }
}
