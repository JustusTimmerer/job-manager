using JobManager.Domain.SeedWork;

namespace JobManager.Domain.Applications;

public static class JobApplicationFailures
{
    public static NotFoundException NotFound(long id) => new($"The application {id} does not exist.");
}
