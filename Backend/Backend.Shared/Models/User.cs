using System.ComponentModel.DataAnnotations;

namespace Backend.Models
{
    public class User
    {
        [Key]
        public int Id { get; set; }

        [Required]
        [MaxLength(80)]
        public required string UserName { get; set; }

        [Required]
        public required byte[] Password { get; set; }

        [Required]
        [EmailAddress]
        [MaxLength(254)]
        public required string Email { get; set; }

        [MaxLength(255)]
        public string? GoogleSubject { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        [MaxLength(64)]
        public string? RefreshToken { get; set; }
        public DateTime? RefreshTokenExpiryTime { get; set; }
        public int CurrentStreakDays { get; set; }
        public ICollection<UserPasswordHistory> PasswordHistory { get; set; } = new List<UserPasswordHistory>();
        public ICollection<UserDailyActivity> DailyActivities { get; set; } = new List<UserDailyActivity>();
    }
}
