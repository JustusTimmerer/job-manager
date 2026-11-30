using JobManager.Application.Addins;
using JobManager.Application.Contracts;

namespace JobManager.Application.Queries;

public sealed class OutlookAddinQuery(OutlookAddin addin)
{
    public OutlookAddinResponse Execute() => OutlookAddinResponse.From(addin);
}
