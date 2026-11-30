using System.Diagnostics.CodeAnalysis;

namespace JobManager.Domain.Applications;

// A cleared stage has an empty Value. Rows from before the stage existed keep
// their old status values, for example "interview1".
public sealed class HistoryEntry
{
    internal HistoryEntry(string field, string value, DateTimeOffset changedAt)
    {
        Field = field;
        Value = value;
        ChangedAt = changedAt;
    }

    [SuppressMessage(
        "Major Code Smell",
        "S1144:Unused private types or members should be removed",
        Justification = "EF Core writes the key that SQLite generates.")]
    public long Id { get; private set; }

    public string Field { get; private set; }

    public string Value { get; private set; }

    public DateTimeOffset ChangedAt { get; private set; }
}
