using System.Buffers.Binary;
using System.Globalization;
using System.Net;

namespace JobManager.Infrastructure.Connections;

internal sealed record LinuxTcpRow(
    IPAddress LocalAddress,
    int LocalPort,
    IPAddress RemoteAddress,
    int RemotePort,
    string State,
    uint UserId)
{
    private const int LocalEndpointField = 1;
    private const int RemoteEndpointField = 2;
    private const int StateField = 3;
    private const int UserField = 7;

    public static IEnumerable<LinuxTcpRow> FromLinuxTable(
        IEnumerable<string> lines)
    {
        foreach (string line in lines)
        {
            string[] fields = line.Split(
                (char[]?)null,
                StringSplitOptions.RemoveEmptyEntries);
            if (fields.Length > UserField
                && TryParseEndpoint(
                    fields[LocalEndpointField],
                    out IPAddress localAddress,
                    out int localPort)
                && TryParseEndpoint(
                    fields[RemoteEndpointField],
                    out IPAddress remoteAddress,
                    out int remotePort)
                && uint.TryParse(
                    fields[UserField],
                    NumberStyles.None,
                    CultureInfo.InvariantCulture,
                    out uint userId))
            {
                yield return new LinuxTcpRow(
                    localAddress,
                    localPort,
                    remoteAddress,
                    remotePort,
                    fields[StateField],
                    userId);
            }
        }
    }

    // An endpoint is the address and the port in hexadecimal, for example
    // 0100007F:BAC3 for 127.0.0.1:47811.
    private static bool TryParseEndpoint(
        string endpoint,
        out IPAddress address,
        out int port)
    {
        address = IPAddress.None;
        port = 0;
        int colon = endpoint.IndexOf(':', StringComparison.Ordinal);
        return colon > 0
            && TryParseAddress(endpoint[..colon], out address)
            && int.TryParse(
                endpoint.AsSpan(colon + 1),
                NumberStyles.AllowHexSpecifier,
                CultureInfo.InvariantCulture,
                out port);
    }

    // The kernel writes each 32-bit word of an address in the byte order of
    // the computer, which is little-endian on x64. A mapped IPv4 address of a
    // dual-mode socket becomes the IPv4 address itself.
    private static bool TryParseAddress(string hexadecimal, out IPAddress address)
    {
        address = IPAddress.None;
        if (hexadecimal.Length is not (8 or 32))
        {
            return false;
        }

        byte[] bytes = new byte[hexadecimal.Length / 2];
        for (int word = 0; word < bytes.Length / sizeof(uint); word++)
        {
            if (!uint.TryParse(
                hexadecimal.AsSpan(word * 8, 8),
                NumberStyles.AllowHexSpecifier,
                CultureInfo.InvariantCulture,
                out uint value))
            {
                return false;
            }

            BinaryPrimitives.WriteUInt32LittleEndian(
                bytes.AsSpan(word * sizeof(uint)),
                value);
        }

        var parsed = new IPAddress(bytes);
        address = parsed.IsIPv4MappedToIPv6 ? parsed.MapToIPv4() : parsed;
        return true;
    }
}
