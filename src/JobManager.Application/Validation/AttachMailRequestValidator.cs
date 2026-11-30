using JobManager.Application.Contracts;
using JobManager.Domain.Activities;
using JobManager.Domain.Applications;

namespace JobManager.Application.Validation;

public sealed class AttachMailRequestValidator : IRequestValidator<AttachMailRequest>
{
    public bool ClientPreventsRefusals => true;

    public IReadOnlyDictionary<string, string[]> Validate(AttachMailRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        if (request.ApplicationId is null)
        {
            if (request.NewCompany is null)
            {
                errors["newCompany"] = ["Company is required."];
            }

            if (request.NewTitle is null)
            {
                errors["newTitle"] = ["Job title is required."];
            }
        }
        else
        {
            if (request.NewCompany is not null)
            {
                errors["newCompany"] = ["Leave the company empty when an application is chosen."];
            }

            if (request.NewTitle is not null)
            {
                errors["newTitle"] = ["Leave the job title empty when an application is chosen."];
            }
        }

        if (request.Status is not null && !Statuses.IsKnown(request.Status))
        {
            errors["status"] = ["Unknown status."];
        }

        if (request.Stage is not null && !Stages.IsKnown(request.Stage))
        {
            errors["stage"] = ["Unknown stage."];
        }

        if (request.Direction is not null && !Directions.IsKnown(request.Direction))
        {
            errors["direction"] = ["Direction must be incoming or outgoing."];
        }

        return errors;
    }
}
