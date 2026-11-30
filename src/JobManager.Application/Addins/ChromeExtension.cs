using JobManager.Domain.Desktop;
using Microsoft.Extensions.Hosting;

namespace JobManager.Application.Addins;

// The setup puts the extension next to the program, and the desktop host makes
// the program folder its content root.
public sealed class ChromeExtension(
    IExtensionCopy copy,
    IHostEnvironment host)
{
    // Set once the start found the copy current or replaced it. A request
    // never inspects the copy, because that can fail.
    private volatile bool _copyIsCurrent;

    private string ProgramDirectory =>
        Path.Combine(host.ContentRootPath, "extension");

    public string? CopyDirectory => copy.CopyDirectory;

    // The folder for Load unpacked, or null without an extension next to the
    // program, as in a build from the repository.
    public string? FindDirectory()
    {
        if (!Directory.Exists(ProgramDirectory))
        {
            return null;
        }

        return _copyIsCurrent ? copy.CopyDirectory : ProgramDirectory;
    }

    // True when it replaced the copy.
    public bool UpdateCopy()
    {
        if (copy.CopyDirectory is null || !Directory.Exists(ProgramDirectory))
        {
            return false;
        }

        bool replaced = !copy.IsCurrent(ProgramDirectory);
        if (replaced)
        {
            copy.Replace(ProgramDirectory);
        }

        _copyIsCurrent = true;
        return replaced;
    }
}
