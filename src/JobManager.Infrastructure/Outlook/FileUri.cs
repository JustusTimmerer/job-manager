using System.Globalization;
using System.Text;

namespace JobManager.Infrastructure.Outlook;

// The .NET Framework loader inside Outlook reads the CodeBase without decoding
// %XX, so the path stays raw, as RegAsm writes it. FileUri in
// installer\windows\JobManager.iss follows the same rule.
internal static class FileUri
{
    // RFC 3986 pchar without the percent-encoded form, and the slash.
    private const string Pchar = "-._~!$&'()*+,;=:@/";

    public static string FromPath(string path) =>
        "file:///" + path.Replace('\\', '/');

    // The escaped CodeBase of the setups up to 1.0.4.0, then of the first
    // build of 1.0.4.1, as EscapedFileUri in the setup writes them.
    public static IReadOnlyList<string> EarlierForms(string path) =>
        [Escaped(path, outsidePchar: false), Escaped(path, outsidePchar: true)];

    private static string Escaped(string path, bool outsidePchar)
    {
        var uri = new StringBuilder("file:///");
        string slashed = path.Replace('\\', '/');
        int index = 0;
        while (index < slashed.Length)
        {
            int code = slashed[index];
            int units = 1;
            if (outsidePchar && char.IsSurrogatePair(slashed, index))
            {
                code = char.ConvertToUtf32(slashed, index);
                units = 2;
            }
            else if (outsidePchar && char.IsSurrogate(slashed[index]))
            {
                code = 0xFFFD;
            }

            bool raw = outsidePchar
                ? code < 0x80
                    && (char.IsAsciiLetterOrDigit((char)code)
                        || Pchar.Contains((char)code))
                : code is < 0x80 and not ' ';
            if (raw)
            {
                uri.Append((char)code);
            }
            else
            {
                AppendUtf8(uri, code);
            }

            index += units;
        }

        return uri.ToString();
    }

    // The old setup encoded each UTF-16 unit on its own, also a lone
    // surrogate, so this does not use Encoding.UTF8.
    private static void AppendUtf8(StringBuilder uri, int code)
    {
        int[] bytes = code switch
        {
            < 0x80 => [code],
            < 0x800 => [0xC0 | (code >> 6), 0x80 | (code & 0x3F)],
            < 0x10000 =>
            [
                0xE0 | (code >> 12),
                0x80 | ((code >> 6) & 0x3F),
                0x80 | (code & 0x3F),
            ],
            _ =>
            [
                0xF0 | (code >> 18),
                0x80 | ((code >> 12) & 0x3F),
                0x80 | ((code >> 6) & 0x3F),
                0x80 | (code & 0x3F),
            ],
        };
        foreach (int part in bytes)
        {
            uri.Append('%').Append(
                part.ToString("X2", CultureInfo.InvariantCulture));
        }
    }
}
