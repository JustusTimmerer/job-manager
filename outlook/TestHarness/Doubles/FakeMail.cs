namespace TestHarness.Doubles;

// Public, because OutlookMail calls it late-bound from another assembly.
public sealed class FakeMail(string subject, bool readOnlyCopy = false)
{
    public string Subject { get; } = subject;

    public string? SavedPath { get; private set; }

    public void SaveAs(string path, int format)
    {
        File.WriteAllBytes(path, [0xD0, 0xCF, 0x11, 0xE0]);
        if (readOnlyCopy)
        {
            File.SetAttributes(path, FileAttributes.ReadOnly);
        }
        SavedPath = path;
    }

    public void RemoveCopy()
    {
        if (SavedPath is not null && File.Exists(SavedPath))
        {
            File.SetAttributes(SavedPath, FileAttributes.Normal);
            File.Delete(SavedPath);
        }
    }
}
