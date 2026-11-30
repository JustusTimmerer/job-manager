using System.Net;

namespace JobManager.Domain.UserBoundary;

// Only the user who runs the app can use it. A connection whose owner is not
// found is refused like one of another user.
public interface IConnectionOwners
{
    ClientOwner FindClientOwner(
        IPAddress clientAddress,
        int clientPort,
        int serverPort);

    bool IsHeldByOtherUser(int port);
}
