using JobManager.Application.Contracts;
using JobManager.Domain.Activities;

namespace JobManager.Application.Validation;

public sealed class MailImportRequestValidator : IRequestValidator<MailImportRequest>
{
    // A dropped file can be empty, and the UI does not look into it.
    public bool ClientPreventsRefusals => false;

    public IReadOnlyDictionary<string, string[]> Validate(MailImportRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        if (request.File.Content.Length == 0)
        {
            errors["file"] = ["The mail file is empty."];
        }

        if (request.Direction is not null && !Directions.IsKnown(request.Direction))
        {
            errors["direction"] = ["Direction must be incoming or outgoing."];
        }

        return errors;
    }
}
