using System.Diagnostics.CodeAnalysis;

namespace JobManager.Domain.Activities;

public sealed class ActivityFileContent
{
    internal ActivityFileContent(byte[] data)
    {
        Data = data;
    }

    [SuppressMessage(
        "Major Code Smell",
        "S1144:Unused private types or members should be removed",
        Justification =
            "EF Core writes the key of the file that the content belongs to.")]
    public long Id { get; private set; }

    public byte[] Data { get; private set; }
}
