namespace JobManager.Application.Contracts;

public sealed record OpenExternalRequest
{
    public required string Url { get; init => field = value.Trim(); }

    public Uri ToLink() => new(Url, UriKind.Absolute);
}
