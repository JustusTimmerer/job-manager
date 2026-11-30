using System.Net;
using System.Net.Sockets;
using JobManager.Domain.UserBoundary;
using JobManager.Infrastructure.Connections;

namespace JobManager.Tests.Unit.Infrastructure.Connections;

public sealed class ConnectionOwnersTests
{
    private const int EndpointMapperPort = 135;

    private readonly ConnectionOwners _owners = new();

    private static CancellationToken Cancellation =>
        TestContext.Current.CancellationToken;

    [Fact]
    public async Task FindClientOwner_ConnectionOfThisTestProcess_IsTheOwnUser()
    {
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        int serverPort = ((IPEndPoint)listener.LocalEndpoint).Port;
        using var client = new TcpClient();
        await client.ConnectAsync(IPAddress.Loopback, serverPort, Cancellation);
        int clientPort =
            Assert.IsType<IPEndPoint>(client.Client.LocalEndPoint).Port;

        Assert.Equal(
            ClientOwner.OwnUser,
            _owners.FindClientOwner(
                IPAddress.Loopback,
                clientPort,
                serverPort));
    }

    [Fact]
    public async Task FindClientOwner_ConnectionToAnotherAccount_IsTheOwnUser()
    {
        using var client = new TcpClient();
        try
        {
            await client.ConnectAsync(
                IPAddress.Loopback,
                EndpointMapperPort,
                Cancellation);
        }
        catch (SocketException)
        {
            Assert.Skip("Nothing listens on 127.0.0.1:135 on this computer.");
        }

        int clientPort =
            Assert.IsType<IPEndPoint>(client.Client.LocalEndPoint).Port;

        Assert.Equal(
            ClientOwner.OwnUser,
            _owners.FindClientOwner(
                IPAddress.Loopback,
                clientPort,
                EndpointMapperPort));
        Assert.Equal(
            ClientOwner.OtherUser,
            _owners.FindClientOwner(
                IPAddress.Loopback,
                EndpointMapperPort,
                clientPort));
    }

    [Fact]
    public void FindClientOwner_NoSuchConnection_IsNotFound()
    {
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        int serverPort = ((IPEndPoint)listener.LocalEndpoint).Port;

        Assert.Equal(
            ClientOwner.NotFound,
            _owners.FindClientOwner(IPAddress.Loopback, 1, serverPort));
    }

    [Fact]
    public void IsHeldByOtherUser_PortThatThisTestProcessListensOn_IsNotHeldByAnotherUser()
    {
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        int port = ((IPEndPoint)listener.LocalEndpoint).Port;

        Assert.False(_owners.IsHeldByOtherUser(port));
    }
}
