namespace JobManager.Application.Validation;

// Owns the content rules of one request contract. An empty result means that
// the request is valid.
public interface IRequestValidator<in TRequest>
{
    // True where the project's own UI already refuses every input that this
    // validator refuses.
    bool ClientPreventsRefusals { get; }

    IReadOnlyDictionary<string, string[]> Validate(TRequest request);
}
