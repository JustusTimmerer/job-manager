using System.Globalization;
using JobManager.Application.Contracts;
using JobManager.Domain.Settings;

namespace JobManager.Application.Validation;

public sealed class SettingRequestValidator : IRequestValidator<SettingRequest>
{
    private static readonly string _valueTooLong =
        "A setting value can have at most "
        + Setting.MaxValueLength.ToString("N0", CultureInfo.InvariantCulture)
        + " characters.";

    // The UI uses fixed keys, but it does not limit the size of a value.
    public bool ClientPreventsRefusals => false;

    public IReadOnlyDictionary<string, string[]> Validate(SettingRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        if (!Setting.IsValidKey(request.Key))
        {
            errors["key"] = ["Setting keys use letters, digits, dots, dashes and underscores."];
        }

        if (!Setting.IsValidValue(request.Value.GetRawText()))
        {
            errors["value"] = [_valueTooLong];
        }

        return errors;
    }
}
