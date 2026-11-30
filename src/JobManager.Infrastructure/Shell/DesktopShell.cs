using System.ComponentModel;
using System.Diagnostics;
using System.Security.Cryptography;
using JobManager.Domain.Desktop;
using JobManager.Domain.SeedWork;
using JobManager.Infrastructure.Configuration;
using JobManager.Infrastructure.Files;
using JobManager.Infrastructure.Mail;
using Microsoft.Extensions.Options;

namespace JobManager.Infrastructure.Shell;

// Windows opens a target through the shell, Linux through xdg-open.
internal sealed class DesktopShell(IOptions<StorageOptions> storage) : IDesktopShell
{
    private static readonly TimeSpan _openerWait = TimeSpan.FromSeconds(2);

    public void OpenLink(Uri link)
    {
        if (link.Scheme == Uri.UriSchemeMailto)
        {
            Start(link.AbsoluteUri, DesktopFailures.NoMailProgramToWrite);
            return;
        }

        if (link.Scheme != Uri.UriSchemeHttp && link.Scheme != Uri.UriSchemeHttps)
        {
            throw new ArgumentException(
                "Only web links and mail addresses can be opened.",
                nameof(link));
        }

        Start(link.AbsoluteUri, DesktopFailures.NoBrowser);
    }

    public void OpenMailFile(string fileName, byte[] content) =>
        Start(WriteCopy(fileName, content), DesktopFailures.NoMailProgram);

    // The copies stay in the data folder of this database, and no other user
    // can enter their folder. The folder of a copy is named for the hash of
    // the mail, so a copy always holds that mail.
    internal string WriteCopy(string fileName, byte[] content)
    {
        string directory = Path.Combine(
            storage.Value.DataDirectory,
            "mail-copies",
            Convert.ToHexString(SHA256.HashData(content)));
        OwnerOnlyDirectory.Create(directory);
        string path = Path.Combine(directory, MailFileName.Portable(fileName));

        // The mail program can hold the copy open, and Windows refuses to
        // replace an open file.
        if (File.Exists(path))
        {
            return path;
        }

        string partial = $"{path}.{Guid.NewGuid():N}.partial";
        File.WriteAllBytes(partial, content);
        File.Move(partial, path, overwrite: true);
        return path;
    }

    private static void Start(string target, Func<Exception?, DesktopUnavailableException> unavailable)
    {
        Process? opener;
        try
        {
            opener = Process.Start(new ProcessStartInfo(target) { UseShellExecute = true });
        }
        catch (Exception exception) when (exception is Win32Exception
            or PlatformNotSupportedException)
        {
            throw unavailable(exception);
        }

        using (opener)
        {
            // xdg-open reports a missing program only through its exit code. An
            // opener that still runs after the wait has started a program.
            if (OperatingSystem.IsLinux()
                && opener is not null
                && opener.WaitForExit(_openerWait)
                && opener.ExitCode != 0)
            {
                throw unavailable(null);
            }
        }
    }
}
