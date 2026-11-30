using System.Collections.Concurrent;
using System.Net;
using JobManager.Domain.UserBoundary;

namespace JobManager.Tests.Integration.Support.Doubles;

public sealed class FixedConnectionOwners : IConnectionOwners
{
    public bool OwnUser { get; set; } = true;

    public ConcurrentQueue<ConnectionLookup> Lookups { get; } = new();

    public ClientOwner FindClientOwner(
        IPAddress clientAddress,
        int clientPort,
        int serverPort)
    {
        Lookups.Enqueue(
            new ConnectionLookup(clientAddress, clientPort, serverPort));
        return OwnUser ? ClientOwner.OwnUser : ClientOwner.OtherUser;
    }

    public bool IsHeldByOtherUser(int port) => !OwnUser;
}
