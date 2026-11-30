using JobManager.Domain.Mail;

namespace JobManager.Tests.Integration.Support.Doubles;

public sealed class FailingMailFileReader(Exception failure) : IMailFileReader
{
    public ParsedMail Read(byte[] data, string fileName, DateTimeOffset importedAt) => throw failure;
}
