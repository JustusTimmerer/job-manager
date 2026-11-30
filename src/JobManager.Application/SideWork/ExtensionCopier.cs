using JobManager.Application.Addins;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace JobManager.Application.SideWork;

// Brings the copy of the extension up to date when the app starts. Nobody asked
// for the copy, so a failed copy must not stop the app, and this is a
// containment boundary.
public sealed partial class ExtensionCopier(
    ChromeExtension extension,
    ILogger<ExtensionCopier> logger)
    : IHostedService
{
    public Task StartAsync(CancellationToken cancellationToken)
    {
        try
        {
            if (extension.UpdateCopy())
            {
                LogCopied(extension.CopyDirectory);
            }
        }
        catch (Exception exception)
        {
            LogSwallowed(exception, extension.CopyDirectory);
        }

        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken) =>
        Task.CompletedTask;

    [LoggerMessage(LogLevel.Information, "Copied the Chrome extension to {Directory}.")]
    private partial void LogCopied(string? directory);

    [LoggerMessage(
        LogLevel.Error,
        "Side work failed while copying the Chrome extension to {Directory}. "
            + "The app shows the extension in the program folder.")]
    private partial void LogSwallowed(Exception exception, string? directory);
}
