namespace JobManager.Domain.Mail;

public sealed record MailCandidate(long ApplicationId, string Company, string? Url);
