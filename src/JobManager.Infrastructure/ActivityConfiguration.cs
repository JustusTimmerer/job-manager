using JobManager.Domain.Activities;
using JobManager.Domain.Applications;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace JobManager.Infrastructure;

// The file bytes share the table activity_files with the file entries but load
// only on request, so an activity never carries its mail copy into memory.
internal sealed class ActivityConfiguration
    : IEntityTypeConfiguration<Activity>,
    IEntityTypeConfiguration<ActivityFile>,
    IEntityTypeConfiguration<ActivityFileContent>
{
    public void Configure(EntityTypeBuilder<Activity> builder)
    {
        builder.ToTable("activities");
        builder.HasKey(activity => activity.Id);
        builder.Property(activity => activity.Id).HasColumnName("id");
        builder.Property(activity => activity.ApplicationId).HasColumnName("application_id");
        builder.Property(activity => activity.Kind).HasColumnName("kind");
        builder.Property(activity => activity.Direction).HasColumnName("direction");
        builder.Property(activity => activity.StartsAt).HasColumnName("starts_at");
        builder.Property(activity => activity.EndsAt).HasColumnName("ends_at");
        builder.Property(activity => activity.Title).HasColumnName("title");
        builder.Property(activity => activity.Participants).HasColumnName("participants");
        builder.Property(activity => activity.Location).HasColumnName("location");
        builder.Property(activity => activity.Notes).HasColumnName("notes");
        builder.Property(activity => activity.Body).HasColumnName("body");
        builder.Property(activity => activity.Done).HasColumnName("done");
        builder.Property(activity => activity.EmailFrom).HasColumnName("email_from");
        builder.Property(activity => activity.EmailTo).HasColumnName("email_to");
        builder.Property(activity => activity.EmailCc).HasColumnName("email_cc");
        builder.Property(activity => activity.EmailMessageId).HasColumnName("email_message_id");
        builder.Property(activity => activity.EmailHtml).HasColumnName("email_html");
        builder.Property(activity => activity.EmailAttachments).HasColumnName("email_attachments");
        builder.Property(activity => activity.CreatedAt).HasColumnName("created_at");
        builder.Property(activity => activity.UpdatedAt).HasColumnName("updated_at");

        builder.HasOne<JobApplication>()
            .WithMany()
            .HasForeignKey(activity => activity.ApplicationId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasMany(activity => activity.Files)
            .WithOne()
            .HasForeignKey(file => file.ActivityId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.Navigation(activity => activity.Files).HasField("_files");
    }

    public void Configure(EntityTypeBuilder<ActivityFile> builder)
    {
        builder.ToTable("activity_files");
        builder.HasKey(file => file.Id);
        builder.Property(file => file.Id).HasColumnName("id");
        builder.Property(file => file.ActivityId).HasColumnName("activity_id");
        builder.Property(file => file.FileName).HasColumnName("file_name");
        builder.Property(file => file.ContentType).HasColumnName("content_type");
        builder.Property(file => file.Size).HasColumnName("size");
        builder.Property(file => file.CreatedAt).HasColumnName("created_at");
        builder.HasOne<ActivityFileContent>("_content")
            .WithOne()
            .HasForeignKey<ActivityFileContent>(content => content.Id);
        builder.Navigation("_content").IsRequired();
    }

    public void Configure(EntityTypeBuilder<ActivityFileContent> builder)
    {
        builder.ToTable("activity_files");
        builder.HasKey(content => content.Id);
        builder.Property(content => content.Id).HasColumnName("id");
        builder.Property(content => content.Data).HasColumnName("data");
    }
}
