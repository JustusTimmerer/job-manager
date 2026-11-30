using System.Text.RegularExpressions;

namespace JobManager.Infrastructure.Mail;

// One rule for the name of a mail file on every system: the strictest one,
// so that Windows can write every name.
internal static partial class MailFileName
{
    public static string Portable(string fileName)
    {
        string lastSegment =
            fileName[(fileName.LastIndexOfAny(['/', '\\']) + 1)..];
        string name = string.Concat(lastSegment.Where(IsAllowed)).Trim();
        if (name.Length == 0)
        {
            return "mail";
        }

        string stem = name.Split('.')[0].TrimEnd();
        return DeviceName().IsMatch(stem) ? $"_{name}" : name;
    }

    private static bool IsAllowed(char character) =>
        character is >= ' '
            and not ('"' or '<' or '>' or '|' or ':' or '*' or '?'
                or '\\' or '/');

    [GeneratedRegex(
        @"^(CON|CONIN\$|CONOUT\$|PRN|AUX|NUL|COM[0-9¹²³]|LPT[0-9¹²³])$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex DeviceName();
}
