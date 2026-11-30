namespace JobManager.OutlookAddin.Mail;

internal sealed class ExportedMail(
    string subject,
    string fileName,
    byte[] data,
    string direction)
{
    public string Subject { get; } = subject;
    public string FileName { get; } = fileName;
    public byte[] Data { get; } = data;
    public string Direction { get; } = direction;
}
