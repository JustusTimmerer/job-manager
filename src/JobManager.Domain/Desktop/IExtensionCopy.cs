namespace JobManager.Domain.Desktop;

// On Linux, Chrome loads the extension from a copy in the Documents folder,
// because a Flatpak Chrome cannot read the program folder.
public interface IExtensionCopy
{
    // Null where Chrome loads the extension from the program folder.
    string? CopyDirectory { get; }

    // The copy holds the files of the source, each with the same content, and
    // no other file.
    bool IsCurrent(string sourceDirectory);

    void Replace(string sourceDirectory);
}
