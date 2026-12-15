using Backend.Models;
using Microsoft.EntityFrameworkCore;

namespace Backend.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
        {
        }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.Entity<User>()
                .HasIndex(u => u.Email)
                .IsUnique();

            modelBuilder.Entity<User>()
                .Property(u => u.Email)
                .HasMaxLength(254);

            modelBuilder.Entity<User>()
                .HasIndex(u => u.UserName)
                .IsUnique();

            modelBuilder.Entity<User>()
                .HasIndex(u => u.GoogleSubject)
                .IsUnique()
                .HasFilter("\"GoogleSubject\" IS NOT NULL");

            modelBuilder.Entity<User>()
                .Property(u => u.RefreshToken)
                .HasMaxLength(64);

            modelBuilder.Entity<User>()
                .HasIndex(u => u.RefreshToken)
                .IsUnique()
                .HasFilter("\"RefreshToken\" IS NOT NULL");

            modelBuilder.Entity<UserProgressSettings>()
                .HasIndex(settings => settings.UserId)
                .IsUnique();

            modelBuilder.Entity<UserProgressSettings>()
                .HasMany(settings => settings.SkipCountsOfUsers)
                .WithOne()
                .HasPrincipalKey(settings => settings.UserId)
                .HasForeignKey(skip => skip.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<SkipCountsOfUsers>()
                .HasIndex(skip => new { skip.UserId, skip.UserLevel })
                .IsUnique();

            modelBuilder.Entity<UserWordProgress>()
                .HasIndex(progress => new { progress.UserId, progress.WordId })
                .IsUnique();

            modelBuilder.Entity<UserWordProgress>()
                .HasIndex(progress => new
                {
                    progress.UserId,
                    progress.IsLearned,
                    progress.NextReviewDate
                });

            modelBuilder.Entity<UserWordProgress>()
                .HasIndex(progress => new { progress.UserId, progress.CreateAt });

            modelBuilder.Entity<Word>()
                .HasIndex(word => word.Level);

            modelBuilder.Entity<UserPasswordHistory>()
                .HasOne(history => history.User)
                .WithMany(user => user.PasswordHistory)
                .HasForeignKey(history => history.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<UserPasswordHistory>()
                .HasIndex(history => new { history.UserId, history.ChangedAtUtc });

            modelBuilder.Entity<UserDailyActivity>()
                .HasOne(activity => activity.User)
                .WithMany(user => user.DailyActivities)
                .HasForeignKey(activity => activity.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<UserDailyActivity>()
                .HasIndex(activity => new { activity.UserId, activity.ActivityDate })
                .IsUnique();

            modelBuilder.Entity<StoryJob>()
                .HasIndex(job => new { job.UserId, job.CreatedAtUtc });

            base.OnModelCreating(modelBuilder);
        }

        public DbSet<User> Users { get; set; }
        public DbSet<UserProgressSettings> UserProgressSettings { get; set; }
        public DbSet<Word> Words { get; set; }
        public DbSet<UserWordProgress> UserWordProgresses { get; set; }
        public DbSet<UserPasswordHistory> UserPasswordHistories { get; set; }
        public DbSet<UserDailyActivity> UserDailyActivities { get; set; }
        public DbSet<StoryJob> StoryJobs { get; set; }
        public DbSet<SkipCountsOfUsers> SkipCountsOfUsers { get; set; }
        public DbSet<Tr2En> Tr2En { get; set; }
    }
}
