using JobManager.Application.Contracts;

namespace JobManager.Application.Validation;

public sealed class CreateActivityRequestValidator : IRequestValidator<CreateActivityRequest>
{
    public bool ClientPreventsRefusals => true;

    public IReadOnlyDictionary<string, string[]> Validate(
        CreateActivityRequest request) =>
        ActivityRules.Validate(
            request.Kind,
            request.Direction,
            request.StartsAt,
            request.EndsAt,
            request.Title);
}
