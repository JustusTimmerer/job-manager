namespace JobManager.Domain.Mail;

public sealed record MailSuggestion(long ApplicationId, int Score, string Reason);
