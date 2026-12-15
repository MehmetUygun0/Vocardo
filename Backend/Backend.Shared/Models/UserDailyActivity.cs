using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Backend.Models
{
    public class UserDailyActivity
    {
        [Key]
        public int Id { get; set; }

        [ForeignKey(nameof(User))]
        public int UserId { get; set; }

        [Column(TypeName = "date")]
        public DateTime ActivityDate { get; set; }

        public int AttemptCount { get; set; }
        public int CorrectRecallCount { get; set; }
        public User? User { get; set; }
    }
}
