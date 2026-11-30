using JobManager.Application.Captures;

namespace JobManager.Application.Contracts;

public sealed record PendingMailCreatedResponse
{
    public required Guid Id { get; init; }

    public static PendingMailCreatedResponse From(PendingMail pending) =>
        new() { Id = pending.Id };
}
