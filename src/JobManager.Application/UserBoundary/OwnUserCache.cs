using JobManager.Domain.UserBoundary;

namespace JobManager.Application.UserBoundary;

// The items of a connection keep a found owner, so it is looked up once. An
// owner that was not found is looked up again on the next request.
internal static class OwnUserCache
{
    private static readonly object _ownUserKey = new();

    public static bool IsOwnUser(
        IDictionary<object, object?>? connectionItems,
        Func<ClientOwner> findClientOwner)
    {
        if (connectionItems is not null
            && connectionItems.TryGetValue(_ownUserKey, out object? known)
            && known is bool cached)
        {
            return cached;
        }

        ClientOwner owner = findClientOwner();
        bool ownUser = owner == ClientOwner.OwnUser;
        if (connectionItems is not null && owner != ClientOwner.NotFound)
        {
            connectionItems[_ownUserKey] = ownUser;
        }

        return ownUser;
    }
}
