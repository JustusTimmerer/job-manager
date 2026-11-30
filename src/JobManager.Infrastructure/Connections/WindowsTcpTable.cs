using System.Net;
using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using System.Security.Principal;
using JobManager.Domain.UserBoundary;

namespace JobManager.Infrastructure.Connections;

// The TCP table of Windows names the process at each end of a connection, and
// the token of that process names its user. The table with module data also
// has the creation time of each socket.
[SupportedOSPlatform("windows")]
internal static class WindowsTcpTable
{
    // IPv4 only: a listener of another account on IPv6 is not seen here.
    private const int InternetFamily = 2;
    private const int ListenersWithModule = 6;
    private const int ConnectionsWithModule = 7;
    private const uint InsufficientBuffer = 122;
    private const uint QueryLimitedInformation = 0x1000;
    private const uint TokenQuery = 0x0008;
    private const int TokenUserClass = 1;
    private const int SpareRows = 64;

    private static readonly Lazy<SecurityIdentifier?> _ownUser =
        new(() => ReadProcess((uint)Environment.ProcessId).User);

    public static ClientOwner FindClientOwner(
        IPAddress clientAddress,
        int clientPort,
        int serverPort)
    {
        var client = WindowsTcpRow.ClientEnd(
            Rows(ConnectionsWithModule),
            clientAddress,
            clientPort,
            serverPort);
        if (client is null)
        {
            return ClientOwner.NotFound;
        }

        return IsOwnSocket(client)
            ? ClientOwner.OwnUser
            : ClientOwner.OtherUser;
    }

    public static bool IsHeldByOtherUser(int port) =>
        Rows(ListenersWithModule).Any(row =>
            row.LocalPort == port && !IsOwnSocket(row));

    private static List<WindowsTcpRow> Rows(int tableClass)
    {
        int size = 0;
        byte[] buffer = [];
        // The table can grow between the call that measures it and the call
        // that reads it, so the buffer has room for more rows.
        for (int attempt = 0; attempt < 3; attempt++)
        {
            uint result = GetExtendedTcpTable(
                buffer,
                ref size,
                order: false,
                InternetFamily,
                tableClass,
                reserved: 0);
            if (result == 0)
            {
                return WindowsTcpRow.FromWindowsTable(buffer);
            }

            if (result != InsufficientBuffer)
            {
                return [];
            }

            size += SpareRows * WindowsTcpRow.RowSize;
            buffer = new byte[size];
        }

        return [];
    }

    private static bool IsOwnSocket(WindowsTcpRow row)
    {
        RunningProcess process = ReadProcess(row.ProcessId);
        return row.IsOwnSocket(
            _ownUser.Value?.Value,
            process.User?.Value,
            process.StartedAt);
    }

    // A value that cannot be read stays null, and the row decides on it.
    private static RunningProcess ReadProcess(uint processId)
    {
        IntPtr process = OpenProcess(
            QueryLimitedInformation,
            inherit: false,
            processId);
        if (process == IntPtr.Zero)
        {
            return new RunningProcess(User: null, StartedAt: null);
        }

        try
        {
            bool read = GetProcessTimes(
                process,
                out long startedAt,
                out _,
                out _,
                out _);
            return new RunningProcess(
                ProcessUser(process),
                read ? startedAt : null);
        }
        finally
        {
            CloseHandle(process);
        }
    }

    private static SecurityIdentifier? ProcessUser(IntPtr process)
    {
        if (!OpenProcessToken(process, TokenQuery, out IntPtr token))
        {
            return null;
        }

        try
        {
            return TokenUser(token);
        }
        finally
        {
            CloseHandle(token);
        }
    }

    private static SecurityIdentifier? TokenUser(IntPtr token)
    {
        GetTokenInformation(token, TokenUserClass, IntPtr.Zero, 0, out int length);
        if (length <= 0)
        {
            return null;
        }

        IntPtr buffer = Marshal.AllocHGlobal(length);
        try
        {
            bool read = GetTokenInformation(
                token,
                TokenUserClass,
                buffer,
                length,
                out _);
            return read
                ? new SecurityIdentifier(Marshal.ReadIntPtr(buffer))
                : null;
        }
        finally
        {
            Marshal.FreeHGlobal(buffer);
        }
    }

    [DllImport("iphlpapi.dll")]
    private static extern uint GetExtendedTcpTable(
        byte[] table,
        ref int size,
        bool order,
        int family,
        int tableClass,
        uint reserved);

    [DllImport("kernel32.dll")]
    private static extern IntPtr OpenProcess(
        uint access,
        bool inherit,
        uint processId);

    [DllImport("advapi32.dll")]
    private static extern bool OpenProcessToken(
        IntPtr process,
        uint access,
        out IntPtr token);

    [DllImport("advapi32.dll")]
    private static extern bool GetTokenInformation(
        IntPtr token,
        int informationClass,
        IntPtr information,
        int length,
        out int returnLength);

    [DllImport("kernel32.dll")]
    private static extern bool GetProcessTimes(
        IntPtr process,
        out long creationTime,
        out long exitTime,
        out long kernelTime,
        out long userTime);

    [DllImport("kernel32.dll")]
    private static extern bool CloseHandle(IntPtr handle);

    private sealed record RunningProcess(
        SecurityIdentifier? User,
        long? StartedAt);
}
