using JobManager.Application.Commands;
using JobManager.Application.Contracts;
using JobManager.Application.Queries;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;

namespace JobManager.Application.Endpoints;

public static class OutlookAddinEndpoints
{
    public static void MapOutlookAddinEndpoints(this RouteGroupBuilder api)
    {
        api.MapGet("/outlook-addin", ([FromServices] OutlookAddinQuery query) =>
            query.Execute());

        api.MapPut("/outlook-addin", async (
            OutlookAddinRequest request,
            [FromServices] SwitchOutlookAddinHandler handler,
            CancellationToken cancellationToken) =>
            await handler.HandleAsync(request.On, cancellationToken));
    }
}
