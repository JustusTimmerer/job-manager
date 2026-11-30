using JobManager.Application.Contracts;

namespace JobManager.Application.Validation;

public sealed class UpdateActivityRequestValidator : IRequestValidator<UpdateActivityRequest>
{
    public bool ClientPreventsRefusals => true;

    public IReadOnlyDictionary<string, string[]> Validate(
        UpdateActivityRequest request) =>
        ActivityRules.Validate(
            request.Kind,
            request.Direction,
            request.StartsAt,
            request.EndsAt,
            request.Title);
}
