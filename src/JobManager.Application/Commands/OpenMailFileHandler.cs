using JobManager.Application.Contracts;
using JobManager.Application.Queries;
using JobManager.Domain.Activities;
using JobManager.Domain.Desktop;

namespace JobManager.Application.Commands;

public sealed class OpenMailFileHandler(
    IActivityRepository activities,
    ActivityFileQuery files,
    IDesktopShell shell)
{
    public async Task HandleAsync(long fileId, CancellationToken cancellationToken)
    {
        Activity activity =
            await activities.FindByFileAsync(fileId, cancellationToken)
            ?? throw ActivityFailures.FileNotFound(fileId);
        ActivityFile file = activity.MailFile(fileId);
        StoredFile content = await files.ExecuteAsync(fileId, cancellationToken);
        shell.OpenMailFile(file.FileName, content.Data);
    }
}
