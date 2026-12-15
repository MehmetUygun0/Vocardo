using Backend.Contracts;
using Backend.Models;
using Backend.Models.DTOs;
using Backend.Repositories.IRepositories;
using Backend.Services.IServices;
using MassTransit;

namespace Backend.Services
{
    public class WordService : IWordService
    {
        private const int MaxExtraDailyNewWordSessions = 2;
        private const int MaxTestResultCount = 100;
        private const int FreeLevelWordLimit = 80;
        private const int LibraryUnlockedWordLimit = 80;

        private readonly IWordRepository _wordRepository;
        private readonly IUserProgressRepository _userProgressRepository;
        private readonly IPublishEndpoint _publishEndpoint;

        public WordService(
            IWordRepository wordRepository,
            IUserProgressRepository userProgressRepository,
            IPublishEndpoint publishEndpoint)
        {
            _wordRepository = wordRepository;
            _userProgressRepository = userProgressRepository;
            _publishEndpoint = publishEndpoint;
        }

        public async Task<ServiceResult<List<WordDto>>> DailyWord(
            int userId,
            bool forceNew = false,
            CancellationToken cancellationToken = default)
        {
            DateTime today = DateTime.UtcNow.Date;
            var userProgressSettings = await _userProgressRepository.GetProgressSettingsAsync(
                userId,
                cancellationToken: cancellationToken);

            int currentLevelSkipCount = userProgressSettings.SkipCountsOfUsers
                .FirstOrDefault(s => s.UserLevel == userProgressSettings.UserLevel)
                ?.SkipCount ?? 0;

            if (currentLevelSkipCount >= FreeLevelWordLimit)
            {
                return CreatePremiumRequiredResult(userProgressSettings.UserLevel, currentLevelSkipCount);
            }

            if (userProgressSettings.DailyExtraNewWordSessionDate.Date != today)
            {
                userProgressSettings.DailyExtraNewWordSessionDate = today;
                userProgressSettings.DailyExtraNewWordSessionCount = 0;
                await _userProgressRepository.SaveChangesAsync(cancellationToken);
            }

            int skipCount = userProgressSettings.SkipCountsOfUsers
                .FirstOrDefault(s => s.UserLevel == userProgressSettings.UserLevel)
                ?.SkipCount ?? 0;

            if (skipCount >= FreeLevelWordLimit)
            {
                return CreatePremiumRequiredResult(userProgressSettings.UserLevel, skipCount);
            }

            if (forceNew && userProgressSettings.DailyExtraNewWordSessionCount >= MaxExtraDailyNewWordSessions)
            {
                return ServiceResult<List<WordDto>>.Ok(new List<WordDto>());
            }

            if (!Enum.TryParse<LevelStep>(userProgressSettings.UserLevel, ignoreCase: true, out var levelStep))
            {
                levelStep = LevelStep.A1;
            }

            bool hasCompletedDailyStudyToday = userProgressSettings.LastDailyWord.Date == today;

            List<WordDto> dueWords = forceNew || hasCompletedDailyStudyToday
                ? new List<WordDto>()
                : await _wordRepository.GetDueDailyWordsAsync(userId, today, cancellationToken);

            int remainingFreeWords = Math.Max(0, FreeLevelWordLimit - skipCount);
            int newWordTakeCount = Math.Min(userProgressSettings.NumberOfNewWords, remainingFreeWords);

            List<WordDto> newWords = newWordTakeCount > 0
                ? await _wordRepository.GetNewDailyWordAsync(
                    skipCount,
                    newWordTakeCount,
                    levelStep,
                    cancellationToken)
                : new List<WordDto>();

            if (dueWords.Count == 0)
            {
                return ServiceResult<List<WordDto>>.Ok(newWords);
            }

            var dueWordIds = dueWords.Select(w => w.WordId).ToHashSet();
            return ServiceResult<List<WordDto>>.Ok(dueWords
                .Concat(newWords.Where(w => !dueWordIds.Contains(w.WordId)))
                .ToList());
        }

        public async Task<ServiceResult<QueuedOperationDto>> DailyWordResult(
            int userId,
            List<WordTestResultDto> dto,
            CancellationToken cancellationToken = default)
        {
            if (dto == null || dto.Count == 0)
            {
                return ServiceResult<QueuedOperationDto>.ValidationError("Test sonucu boş olamaz.");
            }

            if (dto.Count > MaxTestResultCount)
            {
                return ServiceResult<QueuedOperationDto>.ValidationError(
                    $"Tek istekte en fazla {MaxTestResultCount} test sonucu gönderilebilir.");
            }

            var normalizedResults = dto
                .Where(item => item.WordId > 0)
                .GroupBy(item => item.WordId)
                .Select(group => group.Last())
                .ToList();

            if (normalizedResults.Count != dto.Count)
            {
                return ServiceResult<QueuedOperationDto>.ValidationError("Geçersiz veya tekrar eden kelime kimlikleri var.");
            }

            var wordIds = normalizedResults.Select(item => item.WordId).ToList();
            var existingWordIds = await _wordRepository.GetExistingWordIdsAsync(wordIds, cancellationToken);
            var missingWordIds = wordIds.Except(existingWordIds).ToList();

            if (missingWordIds.Count > 0)
            {
                return ServiceResult<QueuedOperationDto>.ValidationError(
                    "Geçersiz kelime kimlikleri var.",
                    new
                    {
                        message = "Geçersiz kelime kimlikleri var.",
                        wordIds = missingWordIds
                    });
            }

            var user = await _userProgressRepository.GetUserByIdAsync(userId, cancellationToken: cancellationToken);
            if (user == null)
            {
                return ServiceResult<QueuedOperationDto>.NotFound("Kullanıcı bulunamadı.");
            }

            Guid correlationId = Guid.NewGuid();
            await _publishEndpoint.Publish(new SaveDailyWordResultCommand(
                correlationId,
                userId,
                normalizedResults), cancellationToken);

            return ServiceResult<QueuedOperationDto>.Accepted(new QueuedOperationDto(true, correlationId));
        }

        public async Task<ServiceResult<LibraryWordsResponseDto>> GetLibraryWords(
            int userId,
            string level,
            CancellationToken cancellationToken = default)
        {
            if (!Enum.TryParse<LevelStep>(level?.Trim(), ignoreCase: true, out var parsedLevel) ||
                !Enum.IsDefined(parsedLevel))
            {
                return ServiceResult<LibraryWordsResponseDto>.ValidationError("Geçersiz seviye seçildi.");
            }

            var response = await _wordRepository.GetLibraryWordsByLevelAsync(
                userId,
                parsedLevel.ToString(),
                LibraryUnlockedWordLimit,
                cancellationToken);

            return ServiceResult<LibraryWordsResponseDto>.Ok(response);
        }

        private static ServiceResult<List<WordDto>> CreatePremiumRequiredResult(string level, int skipCount)
        {
            string message = $"{level} seviyesindeki ücretsiz {FreeLevelWordLimit} kelime sınırına ulaştın. Daha fazla günlük kelime çalışması için Premium'a yükseltmelisin.";
            return ServiceResult<List<WordDto>>.Forbidden(
                message,
                new
                {
                    code = "PREMIUM_REQUIRED",
                    level,
                    skipCount,
                    freeLimit = FreeLevelWordLimit,
                    message
                });
        }
    }
}
