using JobManager.Domain.Mail;

namespace JobManager.Application.Captures;

public sealed record PendingMail(
    Guid Id,
    ParsedMail Mail,
    string Direction,
    IReadOnlySet<string> OwnAddresses,
    long Arrival);
