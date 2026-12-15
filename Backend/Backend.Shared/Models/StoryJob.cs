using System.ComponentModel.DataAnnotations;

namespace Backend.Models
{
    public enum StoryJobStatus
    {
        Pending = 0,
        Completed = 1,
        Failed = 2
    }

    public class StoryJob
    {
        [Key]
        public Guid Id { get; set; }

        public int UserId { get; set; }

        public StoryJobStatus Status { get; set; } = StoryJobStatus.Pending;

        public string? Story { get; set; }

        public string? ErrorMessage { get; set; }

        public int? StatusCode { get; set; }

        public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

        public DateTime? CompletedAtUtc { get; set; }
    }
}
