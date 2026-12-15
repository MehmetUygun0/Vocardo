using Backend.Contracts;
using Backend.Models;
using Backend.Repositories.IRepositories;
using Backend.Utility;
using MassTransit;

namespace Backend.Worker.Consumers
{
    public class SaveReadingProgressConsumer : IConsumer<SaveReadingProgressCommand>
    {
        private const int DailyReadingSentenceLimit = 15;

        private readonly IPracticeRepository _practiceRepository;
        private readonly IUserProgressRepository _userProgressRepository;
        private readonly ILogger<SaveReadingProgressConsumer> _logger;

        public SaveReadingProgressConsumer(
            IPracticeRepository practiceRepository,
            IUserProgressRepository userProgressRepository,
            ILogger<SaveReadingProgressConsumer> logger)
        {
            _practiceRepository = practiceRepository;
            _userProgressRepository = userProgressRepository;
            _logger = logger;
        }

        public async Task Consume(ConsumeContext<SaveReadingProgressCommand> context)
        {
            CancellationToken cancellationToken = context.CancellationToken;
            SaveReadingProgressCommand message = context.Message;
            int userId = message.UserId;

            DateTime today = DateTime.UtcNow.Date;
            var settings = await _userProgressRepository.GetProgressSettingsAsync(userId, cancellationToken: cancellationToken);
            bool settingsChanged = ResetDailyReadingIfNeeded(settings, today);

            if (settings.DailyReadingCount >= DailyReadingSentenceLimit)
            {
                if (settingsChanged)
                {
                    await _userProgressRepository.SaveChangesAsync(cancellationToken);
                }

                _logger.LogInformation(
                    "SaveReadingProgressConsumer skipped due to DailyReadingSentenceLimit for UserId {UserId}.",
                    userId);
                return;
            }

            int maxId = await _practiceRepository.GetMaxReadingSentenceIdAsync(cancellationToken);
            int effectiveMaxId = maxId > 0 ? maxId : ReadingLevelRanges.TotalSentenceCount;
            int clampedReadId = Math.Min(message.Progress.LastReadId, effectiveMaxId);

            int nextSkipCount = clampedReadId >= effectiveMaxId
                ? ReadingLevelRanges.GetRange(LevelStep.C1).StartSkipCount
                : Math.Max(settings.ReadingSkipCount, clampedReadId);

            LevelStep nextLevel = ReadingLevelRanges.GetLevelForSkipCount(nextSkipCount);

            settings.DailyReadingCount += 1;
            settings.ReadingSkipCount = nextSkipCount;
            settings.UserLevel = nextLevel.ToString();

            await _userProgressRepository.SaveChangesAsync(cancellationToken);
        }

        private static bool ResetDailyReadingIfNeeded(UserProgressSettings settings, DateTime today)
        {
            if (settings.DailyReadingDate.Date == today)
            {
                return false;
            }

            settings.DailyReadingDate = today;
            settings.DailyReadingCount = 0;
            return true;
        }
    }
}
