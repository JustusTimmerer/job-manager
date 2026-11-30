using System.Text.Json;

namespace JobManager.Tests.Integration.Support;

public static class Json
{
    public static JsonSerializerOptions Options { get; } = new(JsonSerializerDefaults.Web);
}
