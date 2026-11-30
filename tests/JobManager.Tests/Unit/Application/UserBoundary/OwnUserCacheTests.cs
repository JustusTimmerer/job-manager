using JobManager.Application.UserBoundary;
using JobManager.Domain.UserBoundary;

namespace JobManager.Tests.Unit.Application.UserBoundary;

public sealed class OwnUserCacheTests
{
    [Fact]
    public void IsOwnUser_SecondRequestOnTheConnection_KeepsTheFirstAnswer()
    {
        var connectionItems = new Dictionary<object, object?>();
        var answers = new Queue<ClientOwner>(
            [ClientOwner.OtherUser, ClientOwner.OwnUser]);

        bool first = OwnUserCache.IsOwnUser(connectionItems, answers.Dequeue);
        bool second = OwnUserCache.IsOwnUser(connectionItems, answers.Dequeue);

        Assert.False(first);
        Assert.False(second);
        Assert.Single(answers);
    }

    [Fact]
    public void IsOwnUser_OwnerNotFoundOnTheFirstRequest_LooksUpAgain()
    {
        var connectionItems = new Dictionary<object, object?>();
        var answers = new Queue<ClientOwner>(
            [ClientOwner.NotFound, ClientOwner.OwnUser]);

        bool first = OwnUserCache.IsOwnUser(connectionItems, answers.Dequeue);
        bool second = OwnUserCache.IsOwnUser(connectionItems, answers.Dequeue);

        Assert.False(first);
        Assert.True(second);
    }

    [Fact]
    public void IsOwnUser_RequestWithoutConnectionItems_LooksUpEachTime()
    {
        var answers = new Queue<ClientOwner>(
            [ClientOwner.OtherUser, ClientOwner.OwnUser]);

        bool first = OwnUserCache.IsOwnUser(null, answers.Dequeue);
        bool second = OwnUserCache.IsOwnUser(null, answers.Dequeue);

        Assert.False(first);
        Assert.True(second);
    }
}
