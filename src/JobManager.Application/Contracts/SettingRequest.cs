using System.Text.Json;
using Microsoft.AspNetCore.Mvc;

namespace JobManager.Application.Contracts;

public sealed record SettingRequest
{
    [FromRoute]
    public required string Key { get; init; }

    [FromBody]
    public required JsonElement Value { get; init; }
}
