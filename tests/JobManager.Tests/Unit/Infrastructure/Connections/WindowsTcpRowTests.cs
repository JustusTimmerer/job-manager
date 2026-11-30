using System.Buffers.Binary;
using System.Net;
using JobManager.Infrastructure.Connections;

namespace JobManager.Tests.Unit.Infrastructure.Connections;

public sealed class WindowsTcpRowTests
{
    private const uint Loopback = 0x0100007F;
    private const uint OtherAddress = 0x0A01A8C0;
    private const long SocketCreatedAt = 134_045_000_000_000_000;
    private const string OwnUser = "S-1-5-21-1-2-3-1001";
    private const string OtherUser = "S-1-5-20";
    private const int FirstRowOffset = 8;
    private const int RowSize = 160;
    private const int LocalAddressOffset = 4;
    private const int LocalPortOffset = 8;
    private const int RemoteAddressOffset = 12;
    private const int RemotePortOffset = 16;
    private const int ProcessOffset = 20;
    private const int CreatedAtOffset = 24;

    private static readonly IPAddress _loopback = IPAddress.Loopback;
    private static readonly IPAddress _twinAddress =
        IPAddress.Parse("127.0.0.2");
    private static readonly IPAddress _otherAddress =
        IPAddress.Parse("192.168.1.10");

    [Fact]
    public void ClientEnd_BothEndsOfALoopbackConnection_IsTheClientPortRow()
    {
        WindowsTcpRow[] rows =
        [
            Connection(_loopback, 47811, 51000, processId: 200),
            Connection(_loopback, 51000, 47811, processId: 100),
        ];

        Assert.Equal(
            100u,
            WindowsTcpRow.ClientEnd(rows, _loopback, 51000, 47811)?.ProcessId);
    }

    [Fact]
    public void ClientEnd_TwinFromAnotherLoopbackAddress_IsTheRowOfTheTwin()
    {
        WindowsTcpRow[] rows =
        [
            Connection(_loopback, 51000, 47811, processId: 100),
            Connection(_twinAddress, 51000, 47811, processId: 300),
        ];

        Assert.Equal(
            300u,
            WindowsTcpRow.ClientEnd(rows, _twinAddress, 51000, 47811)
                ?.ProcessId);
    }

    [Fact]
    public void ClientEnd_ConnectionToAnotherAddress_IsNotFound()
    {
        WindowsTcpRow[] rows =
            [new(_loopback, 51000, _otherAddress, 47811, 7, SocketCreatedAt)];

        Assert.Null(WindowsTcpRow.ClientEnd(rows, _loopback, 51000, 47811));
    }

    [Fact]
    public void IsOwnSocket_OwnUserStartedBeforeTheSocket_IsTrue()
    {
        WindowsTcpRow row = Connection(_loopback, 51000, 47811, processId: 100);

        Assert.True(row.IsOwnSocket(OwnUser, OwnUser, SocketCreatedAt - 1));
    }

    [Fact]
    public void IsOwnSocket_OwnUserStartedAfterTheSocket_IsFalse()
    {
        WindowsTcpRow row = Connection(_loopback, 51000, 47811, processId: 100);

        Assert.False(row.IsOwnSocket(OwnUser, OwnUser, SocketCreatedAt + 1));
    }

    [Fact]
    public void IsOwnSocket_ProcessOfAnotherUser_IsFalse()
    {
        WindowsTcpRow row = Connection(_loopback, 51000, 47811, processId: 100);

        Assert.False(row.IsOwnSocket(OwnUser, OtherUser, SocketCreatedAt - 1));
    }

    [Fact]
    public void IsOwnSocket_StartOfTheProcessUnknown_IsFalse()
    {
        WindowsTcpRow row = Connection(_loopback, 51000, 47811, processId: 100);

        Assert.False(row.IsOwnSocket(OwnUser, OwnUser, processStartedAt: null));
    }

    [Fact]
    public void IsOwnSocket_OwnUserUnknown_IsFalse()
    {
        WindowsTcpRow row = Connection(_loopback, 51000, 47811, processId: 100);

        Assert.False(row.IsOwnSocket(null, null, SocketCreatedAt - 1));
    }

    [Fact]
    public void FromWindowsTable_TwoModuleRows_ReadsEveryField()
    {
        byte[] table = Table(
            Row(Loopback, 51000, Loopback, 47811, processId: 4242),
            Row(OtherAddress, 47811, Loopback, 51000, processId: 7));

        List<WindowsTcpRow> rows = WindowsTcpRow.FromWindowsTable(table);

        Assert.Equal(
            [
                new WindowsTcpRow(
                    _loopback,
                    51000,
                    _loopback,
                    47811,
                    4242,
                    SocketCreatedAt),
                new WindowsTcpRow(
                    _otherAddress,
                    47811,
                    _loopback,
                    51000,
                    7,
                    SocketCreatedAt),
            ],
            rows);
    }

    [Fact]
    public void FromWindowsTable_CountLargerThanTheBuffer_ReadsOnlyWholeRows()
    {
        byte[] table =
            Table(Row(Loopback, 51000, Loopback, 47811, processId: 1));
        BinaryPrimitives.WriteUInt32LittleEndian(table, 5);

        Assert.Single(WindowsTcpRow.FromWindowsTable(table));
    }

    [Fact]
    public void FromWindowsTable_EmptyBuffer_HasNoRows()
    {
        Assert.Empty(WindowsTcpRow.FromWindowsTable([]));
    }

    private static WindowsTcpRow Connection(
        IPAddress localAddress,
        int localPort,
        int remotePort,
        uint processId) =>
        new(
            localAddress,
            localPort,
            _loopback,
            remotePort,
            processId,
            SocketCreatedAt);

    private static byte[] Table(params byte[][] rows)
    {
        byte[] table = new byte[FirstRowOffset + (rows.Length * RowSize)];
        BinaryPrimitives.WriteUInt32LittleEndian(table, (uint)rows.Length);
        for (int index = 0; index < rows.Length; index++)
        {
            rows[index].CopyTo(table, FirstRowOffset + (index * RowSize));
        }

        return table;
    }

    private static byte[] Row(
        uint localAddress,
        ushort localPort,
        uint remoteAddress,
        ushort remotePort,
        uint processId)
    {
        byte[] row = new byte[RowSize];
        Span<byte> fields = row;
        BinaryPrimitives.WriteUInt32LittleEndian(
            fields[LocalAddressOffset..],
            localAddress);
        BinaryPrimitives.WriteUInt16BigEndian(
            fields[LocalPortOffset..],
            localPort);
        BinaryPrimitives.WriteUInt32LittleEndian(
            fields[RemoteAddressOffset..],
            remoteAddress);
        BinaryPrimitives.WriteUInt16BigEndian(
            fields[RemotePortOffset..],
            remotePort);
        BinaryPrimitives.WriteUInt32LittleEndian(
            fields[ProcessOffset..],
            processId);
        BinaryPrimitives.WriteInt64LittleEndian(
            fields[CreatedAtOffset..],
            SocketCreatedAt);
        return row;
    }
}
