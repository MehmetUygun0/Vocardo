namespace Backend.Models.DTOs
{
    public class DashboardActivityDayDto
    {
        public required DateTime Date { get; set; }
        public int RecalledWords { get; set; }
    }

    public class DashboardRecentWordDto
    {
        public int WordId { get; set; }
        public required string EnglishWord { get; set; }
        public required string TurkishWord { get; set; }
        public required string Stage { get; set; }
        public int ProgressPercentage { get; set; }
        public DateTime? NextReviewDate { get; set; }
        public bool IsLearned { get; set; }
    }

    public class DashboardSummaryDto
    {
        public required string UserName { get; set; }
        public required string CurrentLevel { get; set; }
        public required string FocusMessage { get; set; }
        public int DailyNewWordGoal { get; set; }
        public int DueReviewWords { get; set; }
        public int LearningWords { get; set; }
        public int LearnedWords { get; set; }
        public int RecalledToday { get; set; }
        public int CurrentStreakDays { get; set; }
        public int TotalWordsAtLevel { get; set; }
        public int LearnedWordsAtLevel { get; set; }
        public int LevelProgressPercentage { get; set; }
        public int WeeklyRecallCount { get; set; }
        public int CurrentLevelSkipCount { get; set; }
        public int FreeLevelWordLimit { get; set; }
        public bool IsDailyWordLimitReached { get; set; }
        public required List<DashboardActivityDayDto> WeeklyActivity { get; set; }
        public required List<DashboardRecentWordDto> RecentWords { get; set; }
    }

    public class ActivityRewardDto
    {
        public int CurrentStreakDays { get; set; }
    }
}
