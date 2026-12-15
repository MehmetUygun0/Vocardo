using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Backend.Models
{
    public class SkipCountsOfUsers
    {
        [Key]
        public int Id { get; set; }
        [ForeignKey("User")]
        public int UserId { get; set; }
        public int SkipCount { get; set; } = 0;
        public required string UserLevel { get; set; } 

    }
}
