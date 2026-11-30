using JobManager.Application.Contracts;

namespace JobManager.Application.Validation;

// Only web links and mail addresses count, so a stored link cannot start any
// other program.
public sealed class OpenExternalRequestValidator : IRequestValidator<OpenExternalRequest>
{
    // Links are text that the user typed into an application.
    public bool ClientPreventsRefusals => false;

    public IReadOnlyDictionary<string, string[]> Validate(OpenExternalRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        if (!Uri.TryCreate(request.Url, UriKind.Absolute, out Uri? link)
            || link.Scheme != Uri.UriSchemeHttp
                && link.Scheme != Uri.UriSchemeHttps
                && link.Scheme != Uri.UriSchemeMailto)
        {
            errors["url"] = ["Only web links and mail addresses can be opened."];
        }

        return errors;
    }
}
