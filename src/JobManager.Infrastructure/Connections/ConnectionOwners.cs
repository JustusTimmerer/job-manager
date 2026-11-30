using System.Net;
using JobManager.Domain.UserBoundary;

namespace JobManager.Infrastructure.Connections;

// Job Manager runs on Windows and Linux only. Elsewhere no owner can be found,
// so every connection is refused.
internal sealed class ConnectionOwners : IConnectionOwners
{
    public ClientOwner FindClientOwner(
        IPAddress clientAddress,
        int clientPort,
        int serverPort)
    {
        if (OperatingSystem.IsWindows())
        {
            return WindowsTcpTable.FindClientOwner(
                clientAddress,
                clientPort,
                serverPort);
        }

        return OperatingSystem.IsLinux()
            ? LinuxTcpTable.FindClientOwner(
                clientAddress,
                clientPort,
                serverPort)
            : ClientOwner.NotFound;
    }

    public bool IsHeldByOtherUser(int port)
    {
        if (OperatingSystem.IsWindows())
        {
            return WindowsTcpTable.IsHeldByOtherUser(port);
        }

        return OperatingSystem.IsLinux()
            && LinuxTcpTable.IsHeldByOtherUser(port);
    }
}
