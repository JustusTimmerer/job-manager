using JobManager.Application.Contracts;
using JobManager.Domain.Applications;

namespace JobManager.Application.Validation;

public sealed class StageRequestValidator : IRequestValidator<StageRequest>
{
    public bool ClientPreventsRefusals => true;

    public IReadOnlyDictionary<string, string[]> Validate(StageRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        if (request.Stage is not null && !Stages.IsKnown(request.Stage))
        {
            errors["stage"] = ["Unknown stage."];
        }

        return errors;
    }
}
