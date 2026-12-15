using Backend.Contracts;
using Backend.Models;
using Backend.Repositories.IRepositories;
using MassTransit;

namespace Backend.Worker.Consumers
{
    public class SaveDailyWordResultConsumer : IConsumer<SaveDailyWordResultCommand>
    {
        private const int MaxExtraDailyNewWordSessions = 2;
        private const int FreeLevelWordLimit = 80;

        private readonly IWordRepository _wordRepository;
        private readonly IUserProgressRepository _userProgressRepository;
        private readonly ILogger<SaveDailyWordResultConsumer> _logger;

        public SaveDailyWordResultConsumer(
            IWordRepository wordRepository,
            IUserProgressRepository userProgressRepository,
            ILogger<SaveDailyWordResultConsumer> logger)
        {
            _wordRepository = wordRepository;
            _userProgressRepository = userProgressRepository;
            _logger = logger;
        }

        public async Task Consume(ConsumeContext<SaveDailyWordResultCommand> context)
        {
            CancellationToken cancellationToken = context.CancellationToken;
            SaveDailyWordResultCommand message = context.Message;
            int userId = message.UserId;

            var normalizedResults = message.Results
                .Where(item => item.WordId > 0)
                .GroupBy(item => item.WordId)
                .Select(group => group.Last())
                .ToList();

            if (normalizedResults.Count == 0)
            {
                return;
            }

            var wordIds = normalizedResults.Select(item => item.WordId).ToList();
            var existingWordIds = await _wordRepository.GetExistingWordIdsAsync(wordIds, cancellationToken);
            if (wordIds.Except(existingWordIds).Any())
            {
                _logger.LogWarning(
                    "SaveDailyWordResultConsumer skipped invalid word IDs for UserId {UserId}, CorrelationId {CorrelationId}.",
                    userId,
                    message.CorrelationId);
                return;
            }

            var user = await _userProgressRepository.GetUserByIdAsync(userId, cancellationToken: cancellationToken);
            if (user == null)
            {
                _logger.LogWarning(
                    "SaveDailyWordResultConsumer could not find UserId {UserId}, CorrelationId {CorrelationId}.",
                    userId,
                    message.CorrelationId);
                return;
            }

            DateTime today = DateTime.UtcNow.Date;
            var userProgressSettings = await _userProgressRepository.GetProgressSettingsAsync(
                userId,
                cancellationToken: cancellationToken);

            int currentLevelSkipCount = userProgressSettings.SkipCountsOfUsers
                .FirstOrDefault(s => s.UserLevel == userProgressSettings.UserLevel)
                ?.SkipCount ?? 0;

            if (currentLevelSkipCount >= FreeLevelWordLimit)
            {
                _logger.LogInformation(
                    "SaveDailyWordResultConsumer skipped due to FreeLevelWordLimit for UserId {UserId}.",
                    userId);
                return;
            }

            if (userProgressSettings.DailyExtraNewWordSessionDate.Date != today)
            {
                userProgressSettings.DailyExtraNewWordSessionDate = today;
                userProgressSettings.DailyExtraNewWordSessionCount = 0;
            }

            var existingProgresses = await _userProgressRepository.GetUserWordProgressesByWordIdsAsync(
                userId,
                wordIds,
                cancellationToken);

            var newProgressEntries = new List<UserWordProgress>();
            int newWordsAnsweredCount = 0;
            int newlyLearnedCount = 0;

            foreach (var dtoItem in normalizedResults)
            {
                if (!existingProgresses.TryGetValue(dtoItem.WordId, out var progressItem))
                {
                    newWordsAnsweredCount += 1;

                    if (dtoItem.IsCorrect)
                    {
                        newProgressEntries.Add(new UserWordProgress
                        {
                            UserId = userId,
                            WordId = dtoItem.WordId,
                            CurrentStep = Step.Step6,
                            IsLearned = true,
                            ReviewCount = 1,
                            LastCorrectDate = today,
                            NextReviewDate = null,
                            CreateAt = DateTime.UtcNow
                        });
                        newlyLearnedCount += 1;
                    }
                    else
                    {
                        newProgressEntries.Add(new UserWordProgress
                        {
                            UserId = userId,
                            WordId = dtoItem.WordId,
                            CurrentStep = Step.Start,
                            IsLearned = false,
                            ReviewCount = 0,
                            LastCorrectDate = null,
                            NextReviewDate = GetNextReviewDate(Step.Start),
                            CreateAt = DateTime.UtcNow
                        });
                    }

                    continue;
                }

                bool wasAlreadyLearned = progressItem.IsLearned;
                Step currentStep = ClampStep(progressItem.CurrentStep);

                if (dtoItem.IsCorrect)
                {
                    Step nextStep = GetNextStep(currentStep);

                    progressItem.LastCorrectDate = today;
                    progressItem.CurrentStep = nextStep;
                    progressItem.ReviewCount += 1;
                    progressItem.IsLearned = nextStep == Step.Step6;
                    progressItem.NextReviewDate = progressItem.IsLearned
                        ? null
                        : GetNextReviewDate(nextStep);

                    if (!wasAlreadyLearned && progressItem.IsLearned)
                    {
                        newlyLearnedCount += 1;
                    }
                }
                else
                {
                    progressItem.LastCorrectDate = null;
                    progressItem.NextReviewDate = today.AddDays(2);
                    progressItem.CurrentStep = Step.Start;
                    progressItem.IsLearned = false;
                }
            }

            if (newProgressEntries.Count > 0)
            {
                await _userProgressRepository.AddUserWordProgressesAsync(newProgressEntries, cancellationToken);
            }

            if (newWordsAnsweredCount > 0)
            {
                bool hadCompletedDailyStudyToday = userProgressSettings.LastDailyWord.Date == today;
                if (hadCompletedDailyStudyToday &&
                    userProgressSettings.DailyExtraNewWordSessionCount < MaxExtraDailyNewWordSessions)
                {
                    userProgressSettings.DailyExtraNewWordSessionCount += 1;
                    userProgressSettings.DailyExtraNewWordSessionDate = today;
                }

                await _userProgressRepository.UpdateSkipCountsOfUsersSettingsAsync(
                    userId,
                    newWordsAnsweredCount,
                    userProgressSettings.UserLevel,
                    cancellationToken);
            }

            userProgressSettings.LastDailyWord = today;
            userProgressSettings.TotalWordsLearned += newlyLearnedCount;

            int attemptCount = normalizedResults.Count;
            int correctCount = normalizedResults.Count(item => item.IsCorrect);

            var dailyActivity = await _userProgressRepository.GetDailyActivityAsync(userId, today, cancellationToken);
            if (dailyActivity == null)
            {
                DateTime? previousActivityDate = await _userProgressRepository.GetLatestActivityDateAsync(userId, cancellationToken);
                user.CurrentStreakDays = previousActivityDate == today.AddDays(-1)
                    ? Math.Max(0, user.CurrentStreakDays) + 1
                    : 1;

                dailyActivity = new UserDailyActivity
                {
                    UserId = userId,
                    ActivityDate = today
                };
                await _userProgressRepository.AddDailyActivityAsync(dailyActivity, cancellationToken);
            }

            dailyActivity.AttemptCount += attemptCount;
            dailyActivity.CorrectRecallCount += correctCount;

            await _userProgressRepository.SaveChangesAsync(cancellationToken);
        }

        private static DateTime GetNextReviewDate(Step step)
        {
            DateTime today = DateTime.UtcNow.Date;

            return step switch
            {
                Step.Start => today.AddDays(1),
                Step.Step1 => today.AddDays(5),
                Step.Step2 => today.AddDays(7),
                Step.Step3 => today.AddDays(21),
                Step.Step4 => today.AddMonths(1),
                Step.Step5 => today.AddMonths(2),
                _ => today.AddDays(1)
            };
        }

        private static Step ClampStep(Step step)
        {
            return Enum.IsDefined(step) && step <= Step.Step6
                ? step
                : Step.Step6;
        }

        private static Step GetNextStep(Step step)
        {
            return step >= Step.Step6
                ? Step.Step6
                : step + 1;
        }
    }
}
