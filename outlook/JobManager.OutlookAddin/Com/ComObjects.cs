using System.Runtime.InteropServices;

namespace JobManager.OutlookAddin.Com;

internal static class ComObjects
{
    public static void Release(object? value)
    {
        if (value is not null && Marshal.IsComObject(value))
        {
            Marshal.ReleaseComObject(value);
        }
    }
}
