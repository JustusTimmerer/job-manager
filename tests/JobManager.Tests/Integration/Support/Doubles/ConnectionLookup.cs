using System.Net;

namespace JobManager.Tests.Integration.Support.Doubles;

public sealed record ConnectionLookup(
    IPAddress ClientAddress,
    int ClientPort,
    int ServerPort);
