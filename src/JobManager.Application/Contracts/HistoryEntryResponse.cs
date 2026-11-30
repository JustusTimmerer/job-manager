using System.Linq.Expressions;
using JobManager.Domain.Applications;

namespace JobManager.Application.Contracts;

public sealed record HistoryEntryResponse
{
    private static readonly Func<HistoryEntry, HistoryEntryResponse> _from = Projection.Compile();

    public static Expression<Func<HistoryEntry, HistoryEntryResponse>>
        Projection =>
        entry => new HistoryEntryResponse
        {
            Id = entry.Id,
            Field = entry.Field,
            Value = entry.Value,
            ChangedAt = entry.ChangedAt,
        };

    public required long Id { get; init; }

    public required string Field { get; init; }

    public required string Value { get; init; }

    public required DateTimeOffset ChangedAt { get; init; }

    public static HistoryEntryResponse From(HistoryEntry entry) => _from(entry);
}
