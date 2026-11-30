using JobManager.Application.Addins;
using JobManager.Application.Contracts;
using JobManager.Application.Desktop;
using JobManager.Infrastructure.Configuration;
using Microsoft.Extensions.Options;

namespace JobManager.Application.Queries;

public sealed class InfoQuery(
    IOptions<StorageOptions> storage,
    ChromeExtension extension,
    IDesktopWindow window)
{
    public InfoResponse Execute() => new()
    {
        DatabasePath = storage.Value.DatabasePath,
        ExtensionDirectory = extension.FindDirectory(),
        SystemDark = window.SystemDark,
    };
}
