using System.Diagnostics;

namespace JobManager.OutlookAddin.Diagnostics;

internal static class SwallowedExceptions
{
    public static void Expected(string operation, Exception exception) =>
        Trace.TraceInformation(
            "Job Manager add-in: {0} failed: {1}",
            operation,
            exception);

    public static void Unexpected(string operation, Exception exception) =>
        Trace.TraceError(
            "Job Manager add-in: {0} failed: {1}",
            operation,
            exception);
}
