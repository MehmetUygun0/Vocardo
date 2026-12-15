using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Backend.Models.DTOs
{
    public class WordDto
    {
        public int WordId { get; set; }
        public required string EngWordName { get; set; }
        public required string TurWordName { get; set; }
        public virtual List<WordSampleDto>? WordSamples { get; set; }
    }

    public class LibraryWordItemDto
    {
        public int WordId { get; set; }
        public required string EngWordName { get; set; }
        public required string TurWordName { get; set; }
        public int CurrentStep { get; set; }
        public bool HasProgress { get; set; }
        public bool IsLearned { get; set; }
    }

    public class LibraryWordsResponseDto
    {
        public required string Level { get; set; }
        public int TotalWordsInLevel { get; set; }
        public int UnlockedLimit { get; set; }
        public bool HasLockedWords { get; set; }
        public required List<LibraryWordItemDto> Words { get; set; }
    }
}
