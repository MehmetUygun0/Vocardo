using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Backend.Models
{
    [Table("tr2en")]
    public class Tr2En
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.None)]
        [Column("id")]
        public int Id { get; set; }

        [Column("en")]
        public string? En { get; set; }

        [Column("tr")]
        public string? Tr { get; set; }
    }
}
