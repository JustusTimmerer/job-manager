using JobManager.Domain.Activities;
using JobManager.Domain.Applications;
using JobManager.Domain.Settings;
using JobManager.Infrastructure.Conversions;
using Microsoft.EntityFrameworkCore;

namespace JobManager.Infrastructure;

public sealed class JobManagerDbContext : DbContext
{
    // A save of one row commits when its statement is reset, and the busy
    // retry of the provider does not cover that reset. In a transaction of
    // its own, the save starts with BEGIN IMMEDIATE and commits with COMMIT,
    // and the busy retry covers both.
    public JobManagerDbContext(DbContextOptions<JobManagerDbContext> options)
        : base(options) =>
        Database.AutoTransactionBehavior = AutoTransactionBehavior.Always;

    public DbSet<JobApplication> Applications => Set<JobApplication>();

    public DbSet<Activity> Activities => Set<Activity>();

    public DbSet<ActivityFile> ActivityFiles => Set<ActivityFile>();

    public DbSet<ActivityFileContent> ActivityFileContents => Set<ActivityFileContent>();

    public DbSet<Setting> Settings => Set<Setting>();

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyConfigurationsFromAssembly(
            typeof(JobManagerDbContext).Assembly);

    protected override void ConfigureConventions(
        ModelConfigurationBuilder configurationBuilder) =>
        configurationBuilder
            .Properties<DateTimeOffset>()
            .HaveConversion<DateTimeOffsetTextConverter>();
}
