using System.Globalization;
using System.Net;
using System.Net.Sockets;
using JobManager.Domain.UserBoundary;

namespace JobManager.Infrastructure.Connections;

// Linux lists every TCP socket of the computer with the user that owns it:
// IPv4 sockets in /proc/net/tcp, IPv6 sockets in /proc/net/tcp6.
internal static class LinuxTcpTable
{
    private const string TablePath = "/proc/net/tcp";
    private const string IPv6TablePath = "/proc/net/tcp6";
    private const string StatusPath = "/proc/self/status";
    private const string ListenState = "0A";

    public static ClientOwner FindClientOwner(
        IPAddress clientAddress,
        int clientPort,
        int serverPort)
    {
        if (EffectiveUserId(File.ReadLines(StatusPath)) is not { } own)
        {
            return ClientOwner.NotFound;
        }

        uint? owner =
            ConnectionOwner(Tables(), clientAddress, clientPort, serverPort);
        return owner switch
        {
            null => ClientOwner.NotFound,
            { } user when user == own => ClientOwner.OwnUser,
            _ => ClientOwner.OtherUser,
        };
    }

    public static bool IsHeldByOtherUser(int port) =>
        EffectiveUserId(File.ReadLines(StatusPath)) is { } own
        && ListenerOwners(Tables(), port).Any(owner => owner != own);

    internal static uint? ConnectionOwner(
        IEnumerable<string> table,
        IPAddress clientAddress,
        int clientPort,
        int serverPort)
    {
        foreach (LinuxTcpRow row in LinuxTcpRow.FromLinuxTable(table))
        {
            if (row.LocalAddress.Equals(clientAddress)
                && row.RemoteAddress.Equals(IPAddress.Loopback)
                && row.LocalPort == clientPort
                && row.RemotePort == serverPort)
            {
                return row.UserId;
            }
        }

        return null;
    }

    // A kernel without IPv6 has no /proc/net/tcp6.
    private static IEnumerable<string> Tables() =>
        File.Exists(IPv6TablePath)
            ? File.ReadLines(TablePath).Concat(File.ReadLines(IPv6TablePath))
            : File.ReadLines(TablePath);

    internal static IEnumerable<uint> ListenerOwners(
        IEnumerable<string> table,
        int port) =>
        LinuxTcpRow.FromLinuxTable(table)
            .Where(row =>
                row.State == ListenState
                && row.LocalPort == port
                && HoldsIPv4Port(row.LocalAddress))
            .Select(row => row.UserId);

    // An IPv6 listener holds the IPv4 port only on :: or on a mapped IPv4
    // address, which the row reads as IPv4. The table does not show
    // IPV6_V6ONLY, so :: always counts.
    private static bool HoldsIPv4Port(IPAddress address) =>
        address.AddressFamily == AddressFamily.InterNetwork
        || address.Equals(IPAddress.IPv6Any);

    // The line "Uid:" names the real, the effective, the saved and the file
    // system user. A socket belongs to the effective one.
    internal static uint? EffectiveUserId(IEnumerable<string> status)
    {
        foreach (string line in status)
        {
            string[] fields = line.Split(
                (char[]?)null,
                StringSplitOptions.RemoveEmptyEntries);
            if (fields.Length >= 3
                && fields[0] == "Uid:"
                && uint.TryParse(
                    fields[2],
                    NumberStyles.None,
                    CultureInfo.InvariantCulture,
                    out uint effective))
            {
                return effective;
            }
        }

        return null;
    }
}
