using System.Diagnostics.CodeAnalysis;

namespace JobManager.Application.Concurrency;

// Marks the route that takes the database alone, so it holds no shared lease.
[SuppressMessage(
    "Major Code Smell",
    "S2094:Classes should not be empty",
    Justification =
        "Endpoint metadata is found by its type, so the type is all it "
        + "carries.")]
public sealed class ImportsTheDatabase;
