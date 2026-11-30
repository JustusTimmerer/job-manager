using System.Diagnostics.CodeAnalysis;
using System.Text.RegularExpressions;

namespace JobManager.Domain.Settings;

// A preference of the user interface, for example the column widths.
public sealed partial class Setting
{
    public const int MaxKeyLength = 64;
    public const int MaxValueLength = 64 * 1024;

    public Setting(string key, string value, DateTimeOffset localNow)
    {
        if (!IsValidKey(key))
        {
            throw new ArgumentException($"The setting key '{key}' is not valid.", nameof(key));
        }

        Key = key;
        Value = ValidValue(value);
        UpdatedAt = localNow.ToUniversalTime();
    }

    [SuppressMessage(
        "Major Code Smell",
        "S1144:Unused private types or members should be removed",
        Justification =
            "EF Core materializes the entity through this constructor.")]
    private Setting(string key, string value)
    {
        Key = key;
        Value = value;
    }

    public string Key { get; private set; }

    public string Value { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public static bool IsValidKey(string? key) =>
        key is { Length: > 0 and <= MaxKeyLength } && KeyPattern().IsMatch(key);

    public static bool IsValidValue(string? value) => value is not null && value.Length <= MaxValueLength;

    public void Change(string value, DateTimeOffset localNow)
    {
        Value = ValidValue(value);
        UpdatedAt = localNow.ToUniversalTime();
    }

    private static string ValidValue(string value)
    {
        if (!IsValidValue(value))
        {
            throw new ArgumentException(
                "A setting value must not be null or longer than "
                    + $"{MaxValueLength} characters.",
                nameof(value));
        }

        return value;
    }

    [GeneratedRegex(@"^[A-Za-z0-9._-]+\z")]
    private static partial Regex KeyPattern();
}
