using JobManager.Domain.SeedWork;

namespace JobManager.Domain.Activities;

public static class ActivityFailures
{
    public static NotFoundException NotFound(long id) => new($"The activity {id} does not exist.");

    public static NotFoundException FileNotFound(long fileId) => new($"The file {fileId} does not exist.");

    public static ConflictException FileIsNotMail() => new("Only mail files can be opened directly.");

    public static ConflictException MailAlreadyAttached() =>
        new("This mail is already attached to this application.");
}
