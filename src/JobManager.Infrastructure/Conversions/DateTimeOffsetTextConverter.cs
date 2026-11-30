using System.Globalization;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace JobManager.Infrastructure.Conversions;

// The text that Microsoft.Data.Sqlite writes for a DateTimeOffset, always in
// UTC. Text in one offset sorts and compares like the moments it stands for, so
// SQL can order and filter by it.
internal sealed class DateTimeOffsetTextConverter()
    : ValueConverter<DateTimeOffset, string>(
        value => value
            .ToUniversalTime()
            .ToString(Format, CultureInfo.InvariantCulture),
        text => DateTimeOffset.Parse(text, CultureInfo.InvariantCulture))
{
    private const string Format = @"yyyy\-MM\-dd HH\:mm\:ss.FFFFFFFzzz";
}
