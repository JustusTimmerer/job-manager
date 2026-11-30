namespace JobManager.Application.Validation;

// The boundary refusal of a request that breaks its contract.
public sealed class InvalidRequestException(
    IReadOnlyDictionary<string, string[]> errors,
    bool clientPreventsIt)
    : Exception(
        string.Join(" ", errors.Values.SelectMany(messages => messages)))
{
    public IReadOnlyDictionary<string, string[]> Errors { get; } = errors;

    public bool ClientPreventsIt { get; } = clientPreventsIt;
}
