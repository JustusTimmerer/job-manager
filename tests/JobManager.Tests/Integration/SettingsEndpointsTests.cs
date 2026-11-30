using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using JobManager.Tests.Integration.Support;
using Microsoft.AspNetCore.Http;

namespace JobManager.Tests.Integration;

public sealed class SettingsEndpointsTests : IAsyncDisposable
{
    private const int ShippedValueLimit = 64 * 1024;

    private readonly JobManagerFactory _factory = new();
    private readonly HttpClient _client;

    public SettingsEndpointsTests() => _client = _factory.CreateClient();

    public ValueTask DisposeAsync() => _factory.DisposeAsync();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task GetSettings_NoneSaved_ReturnsEmptyObject()
    {
        using HttpResponseMessage response = await _client.GetAsync("/api/settings", Cancellation);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("{}", await response.Content.ReadAsStringAsync(Cancellation));
    }

    [Fact]
    public async Task SaveSetting_ThenRead_ReturnsTheSameJsonAndTellsTheWindow()
    {
        const string Sort = """{"key":"company","direction":"asc","widths":[120,80.5],"pinned":null}""";

        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Put,
            "/api/settings/list.sort",
            Sort,
            Cancellation);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(Sort, (await ReadSettingsAsync())["list.sort"].GetRawText());
        Assert.Equal(["list.sort"], _factory.Window.ChangedSettings);
    }

    [Fact]
    public async Task SaveSetting_Twice_KeepsTheLatestValue()
    {
        using HttpResponseMessage first = await _client.PutAsJsonAsync("/api/settings/theme", "dark", Cancellation);
        using HttpResponseMessage second = await _client.PutAsJsonAsync("/api/settings/theme", "light", Cancellation);

        Dictionary<string, JsonElement> settings = await ReadSettingsAsync();

        Assert.Equal("\"light\"", Assert.Single(settings).Value.GetRawText());
    }

    [Fact]
    public async Task SaveSetting_KeyOfMaximumLength_IsSaved()
    {
        string key = new('k', 64);

        using HttpResponseMessage response = await _client.PutAsJsonAsync($"/api/settings/{key}", 1, Cancellation);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Contains(key, (await ReadSettingsAsync()).Keys);
    }

    [Theory]
    [InlineData("kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk")]
    [InlineData("theme%20color")]
    [InlineData("theme%3Bcolor")]
    public async Task SaveSetting_InvalidKey_IsRefusedAndStoresNothing(string key)
    {
        using HttpResponseMessage response = await _client.PutAsJsonAsync($"/api/settings/{key}", 1, Cancellation);

        await response.AssertInvalidFieldAsync("key", Cancellation);
        Assert.Empty(await ReadSettingsAsync());
        Assert.Empty(_factory.Window.ChangedSettings);
    }

    [Fact]
    public async Task SaveSetting_KeyWithTrailingLineFeed_IsRefusedAndStoresNothing()
    {
        using HttpResponseMessage response = await _client.PutAsJsonAsync("/api/settings/theme%0A", 1, Cancellation);

        await response.AssertInvalidFieldAsync("key", Cancellation);
        Assert.Empty(await ReadSettingsAsync());
    }

    [Fact]
    public async Task SaveSetting_ValueAtShippedLimit_IsSaved()
    {
        string value = JsonSerializer.Serialize(new string('a', ShippedValueLimit - 2));

        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Put,
            "/api/settings/notes",
            value,
            Cancellation);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(ShippedValueLimit, (await ReadSettingsAsync())["notes"].GetRawText().Length);
    }

    [Fact]
    public async Task SaveSetting_ValueOverShippedLimit_IsRefusedAndStoresNothing()
    {
        string value = JsonSerializer.Serialize(new string('a', ShippedValueLimit - 1));

        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Put,
            "/api/settings/notes",
            value,
            Cancellation);

        await response.AssertInvalidFieldAsync("value", Cancellation);
        Assert.Empty(await ReadSettingsAsync());
    }

    [Fact]
    public async Task SaveSetting_ValueOverShippedLimit_NamesTheLimitInCharacters()
    {
        string value = JsonSerializer.Serialize(new string('a', ShippedValueLimit - 1));

        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Put,
            "/api/settings/notes",
            value,
            Cancellation);

        HttpValidationProblemDetails problem =
            await response.ReadAsync<HttpValidationProblemDetails>(
                Cancellation);
        Assert.Equal(
            ["A setting value can have at most 65,536 characters."],
            problem.Errors["value"]);
    }

    [Fact]
    public async Task SaveSetting_OwnEmailAddressesKeyWithAText_IsSavedLikeAnyOtherKey()
    {
        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Put,
            "/api/settings/ownEmailAddresses",
            "\"alex@example.com\"",
            Cancellation);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(
            "\"alex@example.com\"",
            (await ReadSettingsAsync())["ownEmailAddresses"].GetRawText());
    }

    [Fact]
    public async Task SaveSetting_MalformedJson_ReturnsBadRequest()
    {
        using HttpResponseMessage response = await _client.SendJsonAsync(
            HttpMethod.Put,
            "/api/settings/theme",
            "{dark",
            Cancellation);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    private async Task<Dictionary<string, JsonElement>> ReadSettingsAsync() =>
        await _client.GetFromJsonAsync<Dictionary<string, JsonElement>>(
            "/api/settings",
            Cancellation) ?? [];
}
