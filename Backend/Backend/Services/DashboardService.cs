using Backend.Models;
using Backend.Models.DTOs;
using Backend.Repositories.IRepositories;
using Backend.Services.IServices;

namespace Backend.Services
{
    public class DashboardService : IDashboardService
    {
        private const int FreeLevelWordLimit = 80;
        private readonly IDashboardRepository _dashboardRepository;

        public DashboardService(IDashboardRepository dashboardRepository)
        {
            _dashboardRepository = dashboardRepository;
        }

        public async Task<ServiceResult<DashboardSummaryDto>> GetSummary(
            int userId,
            CancellationToken cancellationToken = default)
        {
            DateTime today = DateTime.UtcNow.Date;
            var user = await _dashboardRepository.GetUserByIdAsync(userId, cancellationToken: cancellationToken);
            if (user == null)
            {
                return ServiceResult<DashboardSummaryDto>.NotFound("Kullanıcı bulunamadı.");
            }

            var settings = await _dashboardRepository.GetProgressSettingsAsync(userId, cancellationToken: cancellationToken);
            string currentLevel = settings?.UserLevel ?? LevelStep.A1.ToString();
            int dailyGoal = settings?.NumberOfNewWords ?? 10;
            int currentLevelSkipCount = settings?.SkipCountsOfUsers
                .FirstOrDefault(skip => skip.UserLevel == currentLevel)
                ?.SkipCount ?? 0;
            bool isDailyWordLimitReached = currentLevelSkipCount >= FreeLevelWordLimit;

            var progresses = await _dashboardRepository.GetProgressesWithWordsAsync(userId, cancellationToken);
            var dailyActivities = await _dashboardRepository.GetDailyActivitiesAsync(
                userId,
                today.AddDays(-6),
                today,
                cancellationToken);
            if (user.CurrentStreakDays > 0 &&
                !dailyActivities.Any(activity => activity.ActivityDate >= today.AddDays(-1)))
            {
                await _dashboardRepository.ResetCurrentStreakAsync(userId, cancellationToken);
                user.CurrentStreakDays = 0;
            }
            int totalWordsAtLevel = await _dashboardRepository.CountWordsAtLevelAsync(currentLevel, cancellationToken);
            int learnedWords = progresses.Count(progress => progress.IsLearned);
            int learningWords = progresses.Count(progress => !progress.IsLearned);
            int dueReviewWords = progresses.Count(progress =>
                !progress.IsLearned &&
                progress.CurrentStep < Step.Step6 &&
                progress.NextReviewDate <= today);
            int recalledToday = dailyActivities
                .FirstOrDefault(activity => activity.ActivityDate == today)
                ?.CorrectRecallCount ?? 0;
            int learnedWordsAtLevel = progresses.Count(progress =>
                progress.IsLearned && progress.Word?.Level == currentLevel);
            int levelProgressPercentage = totalWordsAtLevel == 0
                ? 0
                : (int)Math.Round(learnedWordsAtLevel * 100d / totalWordsAtLevel);

            var weeklyActivity = Enumerable.Range(0, 7)
                .Select(offset => today.AddDays(offset - 6))
                .Select(date => new DashboardActivityDayDto
                {
                    Date = date,
                    RecalledWords = dailyActivities
                        .FirstOrDefault(activity => activity.ActivityDate == date)
                        ?.CorrectRecallCount ?? 0
                })
                .ToList();

            int weeklyRecallCount = weeklyActivity.Sum(day => day.RecalledWords);

            var recentWords = progresses
                .Where(progress => progress.Word != null)
                .OrderByDescending(progress => progress.LastCorrectDate ?? progress.CreateAt)
                .ThenByDescending(progress => progress.Id)
                .Take(4)
                .Select(progress => new DashboardRecentWordDto
                {
                    WordId = progress.WordId,
                    EnglishWord = progress.Word!.EngWordName,
                    TurkishWord = progress.Word.TurWordName,
                    Stage = GetStageLabel(progress),
                    ProgressPercentage = progress.IsLearned
                        ? 100
                        : (int)Math.Round((int)progress.CurrentStep * 100d / (int)Step.Step6),
                    NextReviewDate = progress.NextReviewDate,
                    IsLearned = progress.IsLearned
                })
                .ToList();

            var summary = new DashboardSummaryDto
            {
                UserName = user.UserName,
                CurrentLevel = currentLevel,
                FocusMessage = BuildFocusMessage(dueReviewWords, recalledToday, dailyGoal, learningWords, currentLevel, isDailyWordLimitReached),
                DailyNewWordGoal = dailyGoal,
                DueReviewWords = dueReviewWords,
                LearningWords = learningWords,
                LearnedWords = learnedWords,
                RecalledToday = recalledToday,
                CurrentStreakDays = user.CurrentStreakDays,
                TotalWordsAtLevel = totalWordsAtLevel,
                LearnedWordsAtLevel = learnedWordsAtLevel,
                LevelProgressPercentage = levelProgressPercentage,
                WeeklyRecallCount = weeklyRecallCount,
                CurrentLevelSkipCount = currentLevelSkipCount,
                FreeLevelWordLimit = FreeLevelWordLimit,
                IsDailyWordLimitReached = isDailyWordLimitReached,
                WeeklyActivity = weeklyActivity,
                RecentWords = recentWords
            };

            return ServiceResult<DashboardSummaryDto>.Ok(summary);
        }

        private static string GetStageLabel(UserWordProgress progress)
        {
            if (progress.IsLearned)
            {
                return "Öğrenildi";
            }

            return progress.CurrentStep == Step.Start
                ? "Yeni"
                : $"Adım {(int)progress.CurrentStep}";
        }

        private static string BuildFocusMessage(
            int dueReviewWords,
            int recalledToday,
            int dailyGoal,
            int learningWords,
            string currentLevel,
            bool isDailyWordLimitReached)
        {
            if (isDailyWordLimitReached)
            {
                return $"{currentLevel} seviyesindeki ücretsiz {FreeLevelWordLimit} kelime sınırına ulaştın. Devam etmek için Premium'a yükselt.";
            }

            if (dueReviewWords > 0)
            {
                return $"{dueReviewWords} kelime tekrar için hazır. Önce onları güçlendirelim.";
            }

            if (recalledToday >= dailyGoal)
            {
                return "Günlük hedefini tamamladın. Kısa bir pratikle bilgini pekiştirebilirsin.";
            }

            if (learningWords > 0)
            {
                return "Öğrenme sıran hazır. Kaldığın yerden devam edebilirsin.";
            }

            return "Yeni bir seri başlatmak için bugünün kelimeleri seni bekliyor.";
        }
    }
}
