namespace Backend.Models.DTOs
{
    public class PracticeActivityDto
    {
        public int AttemptCount { get; set; }
        public int CorrectCount { get; set; }
    }

    public class PracticeChoiceDto
    {
        public required string Id { get; set; }
        public required string Text { get; set; }
    }

    public class PracticeQuestionDto
    {
        public int WordId { get; set; }
        public required string QuestionType { get; set; }
        public required string Instruction { get; set; }
        public required string Prompt { get; set; }
        public required string CorrectChoiceId { get; set; }
        public required List<PracticeChoiceDto> Choices { get; set; }
    }

    public class PracticeSessionDto
    {
        public required string Mode { get; set; }
        public required string Title { get; set; }
        public required string Description { get; set; }
        public required List<PracticeQuestionDto> Questions { get; set; }
    }

    public class ReadingSentenceDto
    {
        public int Id { get; set; }
        public required string En { get; set; }
        public required string Tr { get; set; }
        public required string Level { get; set; }
    }

    public class ReadingSessionDto
    {
        public required string CurrentLevel { get; set; }
        public int ReadingSkipCount { get; set; }
        public int TotalCount { get; set; }
        public int DeckSize { get; set; }
        public int DailyLimit { get; set; }
        public int DailyUsedCount { get; set; }
        public int DailyRemainingCount { get; set; }
        public bool IsDailyLimitReached { get; set; }
        public required List<ReadingSentenceDto> Sentences { get; set; }
    }

    public class ReadingProgressRequestDto
    {
        public int LastReadId { get; set; }
    }

    public class ReadingProgressResponseDto
    {
        public required string CurrentLevel { get; set; }
        public int ReadingSkipCount { get; set; }
        public int DailyLimit { get; set; }
        public int DailyUsedCount { get; set; }
        public int DailyRemainingCount { get; set; }
        public bool IsDailyLimitReached { get; set; }
    }

    public class ReadingAdjustRequestDto
    {
        public int CurrentCardId { get; set; }
        public required string Direction { get; set; }
        public int RemainingCount { get; set; }
    }

    public class ReadingAdjustResponseDto
    {
        public required string PreviousLevel { get; set; }
        public required string CurrentLevel { get; set; }
        public bool LevelChanged { get; set; }
        public int ReadingSkipCount { get; set; }
        public int Delta { get; set; }
        public int DailyLimit { get; set; }
        public int DailyUsedCount { get; set; }
        public int DailyRemainingCount { get; set; }
        public bool IsDailyLimitReached { get; set; }
        public required string Message { get; set; }
        public required List<ReadingSentenceDto> Sentences { get; set; }
    }

    public class ReadingLibrarySectionDto
    {
        public required string Key { get; set; }
        public required string Title { get; set; }
        public required string Subtitle { get; set; }
        public required List<ReadingSentenceDto> Sentences { get; set; }
    }

    public class ReadingLibrarySamplesDto
    {
        public int TotalCount { get; set; }
        public int SampleSize { get; set; }
        public required List<ReadingLibrarySectionDto> Sections { get; set; }
    }
}
