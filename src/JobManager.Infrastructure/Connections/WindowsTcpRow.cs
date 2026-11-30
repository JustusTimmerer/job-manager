using System.Buffers.Binary;
using System.Net;

namespace JobManager.Infrastructure.Connections;

internal sealed record WindowsTcpRow(
    IPAddress LocalAddress,
    int LocalPort,
    IPAddress RemoteAddress,
    int RemotePort,
    uint ProcessId,
    long CreatedAt)
{
    public const int RowSize = 160;
    private const int FirstRowOffset = 8;

    // The row names the process that created the socket. One that started
    // after the socket got the id after the socket closed. This assumes a
    // system clock that does not step back.
    public bool IsOwnSocket(
        string? ownUser,
        string? processUser,
        long? processStartedAt) =>
        ownUser is not null
        && string.Equals(processUser, ownUser, StringComparison.Ordinal)
        && processStartedAt <= CreatedAt;

    public static WindowsTcpRow? ClientEnd(
        IEnumerable<WindowsTcpRow> rows,
        IPAddress clientAddress,
        int clientPort,
        int serverPort) =>
        rows.FirstOrDefault(row =>
            row.LocalAddress.Equals(clientAddress)
            && row.RemoteAddress.Equals(IPAddress.Loopback)
            && row.LocalPort == clientPort
            && row.RemotePort == serverPort);

    // MIB_TCPTABLE_OWNER_MODULE: a count, padding to 8 bytes, then rows of
    // MIB_TCPROW_OWNER_MODULE: state, local address, local port, remote
    // address, remote port, process, the creation time of the socket as a
    // FILETIME, and module data. Addresses and ports are in network order.
    public static List<WindowsTcpRow> FromWindowsTable(ReadOnlySpan<byte> table)
    {
        if (table.Length < FirstRowOffset)
        {
            return [];
        }

        uint count = BinaryPrimitives.ReadUInt32LittleEndian(table);
        var rows = new List<WindowsTcpRow>();
        for (int index = 0; index < count; index++)
        {
            int start = FirstRowOffset + (index * RowSize);
            if (start + RowSize > table.Length)
            {
                break;
            }

            ReadOnlySpan<byte> row = table.Slice(start, RowSize);
            rows.Add(new WindowsTcpRow(
                new IPAddress(row.Slice(4, 4)),
                BinaryPrimitives.ReadUInt16BigEndian(row.Slice(8, 2)),
                new IPAddress(row.Slice(12, 4)),
                BinaryPrimitives.ReadUInt16BigEndian(row.Slice(16, 2)),
                BinaryPrimitives.ReadUInt32LittleEndian(row.Slice(20, 4)),
                BinaryPrimitives.ReadInt64LittleEndian(row.Slice(24, 8))));
        }

        return rows;
    }
}
