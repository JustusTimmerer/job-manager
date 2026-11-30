using System.Net;
using JobManager.Infrastructure.Connections;

namespace JobManager.Tests.Unit.Infrastructure.Connections;

public sealed class LinuxTcpTableTests
{
    private const string Header =
        "  sl  local_address rem_address   st tx_queue rx_queue tr tm->when "
        + "retrnsmt   uid  timeout inode";
    private const string MappedLoopback = "0000000000000000FFFF00000100007F";
    private const string MappedAny = "0000000000000000FFFF000000000000";
    private const string AnyIPv6 = "00000000000000000000000000000000";
    private const string IPv6Loopback = "00000000000000000000000001000000";

    private static readonly IPAddress _loopback = IPAddress.Loopback;
    private static readonly IPAddress _twinAddress =
        IPAddress.Parse("127.0.0.2");

    private static readonly string[] _table =
    [
        Header,
        Row(0, "0100007F:BAC3", "00000000:0000", "0A", 1000),
        Row(1, "0100007F:BAC3", "0100007F:C738", "01", 1000),
        Row(2, "0200007F:C738", "0100007F:BAC3", "01", 2000),
        Row(3, "0100007F:C738", "0F00000A:BAC3", "01", 3000),
        Row(4, "0100007F:C738", "0100007F:BAC3", "01", 1001),
        Row(5, "00000000:0016", "00000000:0000", "0A", 0),
    ];

    private static readonly string[] _ipv6Table =
    [
        Header,
        Row(0, $"{MappedLoopback}:C739", $"{MappedLoopback}:BAC3", "01", 1002),
        Row(1, $"{AnyIPv6}:BAC4", $"{AnyIPv6}:0000", "0A", 1003),
        Row(2, $"{IPv6Loopback}:BAC5", $"{AnyIPv6}:0000", "0A", 1004),
        Row(3, $"{MappedAny}:BAC6", $"{AnyIPv6}:0000", "0A", 1005),
    ];

    [Fact]
    public void ConnectionOwner_ClientEndOfALoopbackConnection_IsTheUserOfThatEnd()
    {
        Assert.Equal(
            1001u,
            LinuxTcpTable.ConnectionOwner(_table, _loopback, 51000, 47811));
    }

    [Fact]
    public void ConnectionOwner_TwinFromAnotherLoopbackAddress_IsTheUserOfTheTwin()
    {
        Assert.Equal(
            2000u,
            LinuxTcpTable.ConnectionOwner(_table, _twinAddress, 51000, 47811));
    }

    [Fact]
    public void ConnectionOwner_ClientEndOfADualModeSocket_IsTheUserOfThatEnd()
    {
        string[] tables = [.. _table, .. _ipv6Table];

        Assert.Equal(
            1002u,
            LinuxTcpTable.ConnectionOwner(tables, _loopback, 51001, 47811));
    }

    [Fact]
    public void ConnectionOwner_NoSuchConnection_IsUnknown()
    {
        Assert.Null(
            LinuxTcpTable.ConnectionOwner(_table, _loopback, 51001, 47811));
    }

    [Fact]
    public void ListenerOwners_PortWithAListenerAndAConnection_NamesOnlyTheListener()
    {
        Assert.Equal([1000u], LinuxTcpTable.ListenerOwners(_table, 47811));
    }

    [Fact]
    public void ListenerOwners_PortWithoutAListener_IsEmpty()
    {
        Assert.Empty(LinuxTcpTable.ListenerOwners(_table, 51000));
    }

    [Fact]
    public void ListenerOwners_DualStackListener_HoldsThePort()
    {
        string[] tables = [.. _table, .. _ipv6Table];

        Assert.Equal([1003u], LinuxTcpTable.ListenerOwners(tables, 47812));
    }

    [Fact]
    public void ListenerOwners_ListenerOnAMappedAddress_HoldsThePort()
    {
        string[] tables = [.. _table, .. _ipv6Table];

        Assert.Equal([1005u], LinuxTcpTable.ListenerOwners(tables, 47814));
    }

    [Fact]
    public void ListenerOwners_IPv6LoopbackListener_DoesNotHoldTheIPv4Port()
    {
        string[] tables = [.. _table, .. _ipv6Table];

        Assert.Empty(LinuxTcpTable.ListenerOwners(tables, 47813));
    }

    [Fact]
    public void EffectiveUserId_StatusOfAProcess_IsTheEffectiveUser()
    {
        string[] status =
        [
            "Name:\tJobManager",
            "Uid:\t1000\t1001\t1001\t1001",
            "Gid:\t1000\t1000\t1000\t1000",
        ];

        Assert.Equal(1001u, LinuxTcpTable.EffectiveUserId(status));
    }

    [Fact]
    public void EffectiveUserId_StatusWithoutUid_IsUnknown()
    {
        Assert.Null(LinuxTcpTable.EffectiveUserId(["Name:\tJobManager"]));
    }

    private static string Row(
        int slot,
        string local,
        string remote,
        string state,
        uint userId) =>
        $"{slot,4}: {local} {remote} {state} 00000000:00000000 00:00000000 "
        + $"00000000 {userId,5}        0 4100{slot} 1 0000000000000000 "
        + "20 4 30 10 -1";
}
