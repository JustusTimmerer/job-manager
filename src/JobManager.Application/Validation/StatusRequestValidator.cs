using JobManager.Application.Contracts;
using JobManager.Domain.Applications;

namespace JobManager.Application.Validation;

public sealed class StatusRequestValidator : IRequestValidator<StatusRequest>
{
    public bool ClientPreventsRefusals => true;

    public IReadOnlyDictionary<string, string[]> Validate(StatusRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        if (!Statuses.IsKnown(request.Status))
        {
            errors["status"] = ["Unknown status."];
        }

        return errors;
    }
}
