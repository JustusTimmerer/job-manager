using System.Diagnostics.CodeAnalysis;
using JobManager.Domain.Mail;

namespace JobManager.Domain.Activities;

public sealed class ActivityFile
{
    [SuppressMessage(
        "Major Code Smell",
        "S4487:Unread \"private\" fields should be removed",
        Justification =
            "EF Core writes the file bytes through this navigation. "
            + "Reads go through a query, so the bytes never load with the "
            + "activity.")]
    private readonly ActivityFileContent? _content;

    internal ActivityFile(string fileName, string contentType, byte[] data, DateTimeOffset createdAt)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(fileName);
        ArgumentException.ThrowIfNullOrWhiteSpace(contentType);
        ArgumentNullException.ThrowIfNull(data);
        FileName = fileName;
        ContentType = contentType;
        Size = data.LongLength;
        CreatedAt = createdAt;
        _content = new ActivityFileContent(data);
    }

    [SuppressMessage(
        "Major Code Smell",
        "S1144:Unused private types or members should be removed",
        Justification =
            "EF Core materializes the entity through this constructor.")]
    private ActivityFile(long id, long activityId, string fileName, string contentType, long size)
    {
        Id = id;
        ActivityId = activityId;
        FileName = fileName;
        ContentType = contentType;
        Size = size;
    }

    [SuppressMessage(
        "Major Code Smell",
        "S1144:Unused private types or members should be removed",
        Justification = "EF Core writes the key that SQLite generates.")]
    public long Id { get; private set; }

    [SuppressMessage(
        "Major Code Smell",
        "S1144:Unused private types or members should be removed",
        Justification =
            "EF Core writes the key of the activity that owns the file.")]
    public long ActivityId { get; private set; }

    public string FileName { get; private set; }

    public string ContentType { get; private set; }

    public long Size { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public bool IsMail => ContentType is MailContentTypes.Msg or MailContentTypes.Eml;
}
