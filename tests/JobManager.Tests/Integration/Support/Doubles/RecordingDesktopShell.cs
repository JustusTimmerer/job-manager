using System.Collections.Concurrent;
using JobManager.Domain.Desktop;

namespace JobManager.Tests.Integration.Support.Doubles;

public sealed record OpenedMailFile(string FileName, byte[] Content);

// Records what the API asks the desktop to open, so no test starts a program on
// the machine.
public sealed class RecordingDesktopShell : IDesktopShell
{
    public ConcurrentQueue<Uri> Links { get; } = new();

    public ConcurrentQueue<OpenedMailFile> MailFiles { get; } = new();

    public Exception? Failure { get; set; }

    public void OpenLink(Uri link)
    {
        ThrowFailure();
        Links.Enqueue(link);
    }

    public void OpenMailFile(string fileName, byte[] content)
    {
        ThrowFailure();
        MailFiles.Enqueue(new OpenedMailFile(fileName, content));
    }

    private void ThrowFailure()
    {
        if (Failure is not null)
        {
            throw Failure;
        }
    }
}
