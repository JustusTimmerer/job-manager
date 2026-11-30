using Microsoft.AspNetCore.Http;

namespace JobManager.Application.Contracts;

public sealed class MailFile
{
    public required byte[] Content { get; init; }

    public static async ValueTask<MailFile?> BindAsync(HttpContext context)
    {
        using var buffer = new MemoryStream();
        await context.Request.Body.CopyToAsync(buffer, context.RequestAborted);
        return new MailFile { Content = buffer.ToArray() };
    }
}
