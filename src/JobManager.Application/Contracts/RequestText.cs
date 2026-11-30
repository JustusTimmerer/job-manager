namespace JobManager.Application.Contracts;

internal static class RequestText
{
    // Blank optional text means that the caller did not set the value.
    public static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
