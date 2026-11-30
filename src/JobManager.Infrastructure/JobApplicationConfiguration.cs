using JobManager.Domain.Applications;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace JobManager.Infrastructure;

internal sealed class JobApplicationConfiguration : IEntityTypeConfiguration<JobApplication>
{
    public void Configure(EntityTypeBuilder<JobApplication> builder)
    {
        builder.ToTable("applications");
        builder.HasKey(application => application.Id);
        builder.Property(application => application.Id).HasColumnName("id");
        builder.Property(application => application.Company).HasColumnName("company");
        builder.Property(application => application.Title).HasColumnName("title");
        builder.Property(application => application.Location).HasColumnName("location");
        builder.Property(application => application.Url).HasColumnName("url");
        builder.Property(application => application.Source).HasColumnName("source");
        builder.Property(application => application.EmploymentType).HasColumnName("employment_type");
        builder.Property(application => application.Salary).HasColumnName("salary");
        builder.Property(application => application.Description).HasColumnName("description");
        builder.Property(application => application.Notes).HasColumnName("notes");
        builder.Property(application => application.Status).HasColumnName("status");
        builder.Property(application => application.Stage).HasColumnName("stage");
        builder.Property(application => application.AppliedOn).HasColumnName("applied_on");
        builder.Property(application => application.StatusChangedAt).HasColumnName("status_changed_at");
        builder.Property(application => application.CreatedAt).HasColumnName("created_at");
        builder.Property(application => application.UpdatedAt).HasColumnName("updated_at");

        builder.OwnsMany(application => application.History, history =>
        {
            history.ToTable("status_history");
            history.WithOwner().HasForeignKey("ApplicationId");
            history.Property<long>("ApplicationId").HasColumnName("application_id");
            history.HasKey(entry => entry.Id);
            history.Property(entry => entry.Id).HasColumnName("id");
            history.Property(entry => entry.Field).HasColumnName("field");
            history.Property(entry => entry.Value).HasColumnName("value");
            history.Property(entry => entry.ChangedAt).HasColumnName("changed_at");
        });
        builder.Navigation(application => application.History).HasField("_history");
    }
}
