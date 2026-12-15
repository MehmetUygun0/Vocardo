using System.ComponentModel.DataAnnotations;

namespace Backend.Models.DTOs
{
    public class WordTestResultDto
    {
        [Range(1, int.MaxValue)]
        public int WordId { get; set; }
        public bool IsCorrect { get; set; }
    }
}
