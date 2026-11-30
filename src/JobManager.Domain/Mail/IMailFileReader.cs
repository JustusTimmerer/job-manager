namespace JobManager.Domain.Mail;

public interface IMailFileReader
{
    // A mail without a date gets importedAt as its date.
    ParsedMail Read(byte[] data, string fileName, DateTimeOffset importedAt);
}
