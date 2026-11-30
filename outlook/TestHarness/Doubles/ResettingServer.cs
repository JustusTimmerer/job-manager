using System.Net;
using System.Net.Sockets;

namespace TestHarness.Doubles;

// Resets each connection, as a server can do with a mail above its size limit.
internal sealed class ResettingServer : IDisposable
{
    private readonly TcpListener _listener = new(IPAddress.Loopback, 0);

    private readonly Thread _resetter;

    private volatile bool _stopped;

    public ResettingServer()
    {
        _listener.Start();
        Port = ((IPEndPoint)_listener.LocalEndpoint).Port;
        _resetter = new Thread(ResetEachConnection) { IsBackground = true };
        _resetter.Start();
    }

    public int Port { get; }

    public void Dispose()
    {
        _stopped = true;
        _resetter.Join();
        _listener.Stop();
    }

    private void ResetEachConnection()
    {
        while (!_stopped)
        {
            if (!_listener.Pending())
            {
                Thread.Sleep(10);
                continue;
            }
            using Socket connection = _listener.AcceptSocket();
            connection.LingerState = new LingerOption(true, 0);
        }
    }
}
