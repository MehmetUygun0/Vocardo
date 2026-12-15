using System.ComponentModel.DataAnnotations;

namespace Backend.Models
{
    public class UserPasswordHistory
    {
        [Key]
        public int Id { get; set; }

        public int UserId { get; set; }

        [Required]
        public required byte[] PasswordHash { get; set; }

        public DateTime ChangedAtUtc { get; set; } = DateTime.UtcNow;

        public User User { get; set; } = null!;
    }
}
