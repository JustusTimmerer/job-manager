using System.Globalization;
using JobManager.Application.Contracts;
using JobManager.Domain.Applications;

namespace JobManager.Application.Validation;

public sealed class ApplicationRequestValidator : IRequestValidator<ApplicationRequest>
{
    // The UI asks for company and title, but its check accepts text that is
    // only spaces.
    public bool ClientPreventsRefusals => false;

    public IReadOnlyDictionary<string, string[]> Validate(ApplicationRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        if (request.Company.Length == 0)
        {
            errors["company"] = ["Company is required."];
        }

        if (request.Title.Length == 0)
        {
            errors["title"] = ["Job title is required."];
        }

        if (!Statuses.IsKnown(request.Status))
        {
            errors["status"] = [$"Status must be one of: {string.Join(", ", Statuses.All)}."];
        }

        if (request.Stage is not null && !Stages.IsKnown(request.Stage))
        {
            errors["stage"] = [$"Stage must be empty or one of: {string.Join(", ", Stages.All)}."];
        }

        if (request.AppliedOn is not null
            && !DateOnly.TryParseExact(
                request.AppliedOn,
                ApplicationRequest.DateFormat,
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out _))
        {
            errors["appliedOn"] = ["Applied on must be a date in the format yyyy-MM-dd."];
        }

        return errors;
    }
}
