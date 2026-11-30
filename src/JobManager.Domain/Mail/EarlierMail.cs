namespace JobManager.Domain.Mail;

public sealed record EarlierMail(long ApplicationId, string? From, string? Recipients);
