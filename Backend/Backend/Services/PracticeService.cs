using Backend.Contracts;
using Backend.Models;
using Backend.Models.DTOs;
using Backend.Repositories.IRepositories;
using Backend.Services.IServices;
using Backend.Utility;
using MassTransit;
using System.Globalization;
using System.Text.RegularExpressions;

namespace Backend.Services
{
    public class PracticeService : IPracticeService
    {
        private const int MaxQuestionCount = 15;
        private const int DailyReadingSentenceLimit = 15;
        private const int DistractorCount = 3;
        private const int DistractorPoolSize = MaxQuestionCount * (DistractorCount + 1);
        private const string LearnedPracticeEmptyDescription =
            "6 tekrar prensibi gereği bir kelimeyi öğrenmek için en az 6 kere doğru bilmiş olman gerek. " +
            "Biz bu kelimelerin ne zaman karşına çıkacağını ayarlıyoruz. " +
            "Şu anda 6 tekrarı doğru tamamladığın bir kelime yok.\n" +
            "Eğer kelimeyi bir kere bile yanlış bilsen süreç başa döner.";

        private readonly IPracticeRepository _practiceRepository;
        private readonly IUserProgressRepository _userProgressRepository;
        private readonly IPublishEndpoint _publishEndpoint;

        public PracticeService(
            IPracticeRepository practiceRepository,
            IUserProgressRepository userProgressRepository,
            IPublishEndpoint publishEndpoint)
        {
            _practiceRepository = practiceRepository;
            _userProgressRepository = userProgressRepository;
            _publishEndpoint = publishEndpoint;
        }

        public async Task<ServiceResult<PracticeSessionDto>> GetSession(
            int userId,
            string mode,
            CancellationToken cancellationToken = default)
        {
            string normalizedMode = (mode ?? string.Empty).Trim().ToLowerInvariant();
            if (normalizedMode is not ("daily" or "learning" or "learned"))
            {
                return ServiceResult<PracticeSessionDto>.ValidationError("Geçersiz pratik modu.");
            }

            DateTime today = DateTime.UtcNow.Date;
            DateTime twoDaysLater = today.AddDays(2);

            var progressItems = await _practiceRepository.GetProgressItemsByModeAsync(
                userId,
                normalizedMode,
                today,
                twoDaysLater,
                MaxQuestionCount,
                cancellationToken);

            List<PracticeWordSource> practiceWords = progressItems
                .Select(progress => new PracticeWordSource(
                    progress.WordId,
                    progress.Word!.EngWordName,
                    progress.Word.TurWordName,
                    progress.Word.Level,
                    progress.Word.WordSamples?.FirstOrDefault()?.EngSamples,
                    progress.Word.WordSamples?.FirstOrDefault()?.TurSamples
                ))
                .ToList();

            List<PracticeQuestionPlan> questionPlans = practiceWords
                .Select(word => new PracticeQuestionPlan(
                    word,
                    Random.Shared.Next(HasSamples(word) ? 4 : 2)))
                .ToList();

            PracticeDistractorPools distractorPools = await LoadDistractorPoolsAsync(
                questionPlans,
                cancellationToken);

            List<PracticeQuestionDto> questions = questionPlans
                .Select(plan => BuildQuestion(plan, distractorPools))
                .ToList();

            var session = new PracticeSessionDto
            {
                Mode = normalizedMode,
                Title = GetModeTitle(normalizedMode),
                Description = GetSessionDescription(normalizedMode, questions.Count),
                Questions = questions
            };

            return ServiceResult<PracticeSessionDto>.Ok(session);
        }

        public async Task<ServiceResult<QueuedOperationDto>> SaveActivity(
            int userId,
            PracticeActivityDto dto,
            CancellationToken cancellationToken = default)
        {
            if (dto == null ||
                dto.AttemptCount <= 0 ||
                dto.AttemptCount > MaxQuestionCount ||
                dto.CorrectCount < 0 ||
                dto.CorrectCount > dto.AttemptCount)
            {
                return ServiceResult<QueuedOperationDto>.ValidationError("Geçersiz pratik aktivite verisi.");
            }

            Guid correlationId = Guid.NewGuid();
            await _publishEndpoint.Publish(new SavePracticeActivityCommand(
                correlationId,
                userId,
                dto), cancellationToken);

            return ServiceResult<QueuedOperationDto>.Accepted(new QueuedOperationDto(true, correlationId));
        }

        public async Task<ServiceResult<ReadingSessionDto>> GetReadingSession(
            int userId,
            CancellationToken cancellationToken = default)
        {
            DateTime today = DateTime.UtcNow.Date;
            var settings = await _userProgressRepository.GetProgressSettingsAsync(
                userId,
                cancellationToken: cancellationToken);
            bool settingsChanged = ResetDailyReadingIfNeeded(settings, today);

            var (dailyUsedCount, dailyRemainingCount, isDailyLimitReached) = GetDailyReadingQuota(settings);

            int maxId = await _practiceRepository.GetMaxReadingSentenceIdAsync(cancellationToken);
            if (maxId <= 0 || isDailyLimitReached)
            {
                if (settingsChanged)
                {
                    await _userProgressRepository.SaveChangesAsync(cancellationToken);
                }

                return ServiceResult<ReadingSessionDto>.Ok(new ReadingSessionDto
                {
                    CurrentLevel = settings.UserLevel,
                    ReadingSkipCount = settings.ReadingSkipCount,
                    TotalCount = Math.Max(0, maxId),
                    DeckSize = isDailyLimitReached ? 0 : Math.Min(ReadingLevelRanges.DefaultDeckSize, dailyRemainingCount),
                    DailyLimit = DailyReadingSentenceLimit,
                    DailyUsedCount = dailyUsedCount,
                    DailyRemainingCount = dailyRemainingCount,
                    IsDailyLimitReached = isDailyLimitReached,
                    Sentences = new List<ReadingSentenceDto>()
                });
            }

            LevelStep userLevel = ReadingLevelRanges.ParseLevel(settings.UserLevel);
            int alignedSkipCount = ReadingLevelRanges.EnsureSkipCountInRange(userLevel, settings.ReadingSkipCount);
            if (alignedSkipCount != settings.ReadingSkipCount)
            {
                settings.ReadingSkipCount = alignedSkipCount;
                settingsChanged = true;
            }

            if (settingsChanged)
            {
                await _userProgressRepository.SaveChangesAsync(cancellationToken);
            }

            int targetDeckSize = Math.Min(ReadingLevelRanges.DefaultDeckSize, dailyRemainingCount);
            var sentences = await LoadGroupedReadingSentencesAsync(
                alignedSkipCount,
                targetDeckSize,
                cancellationToken: cancellationToken);

            if (sentences.Count == 0)
            {
                alignedSkipCount = ReadingLevelRanges.GetRange(userLevel).StartSkipCount;
                settings.ReadingSkipCount = alignedSkipCount;
                await _userProgressRepository.SaveChangesAsync(cancellationToken);

                sentences = await LoadGroupedReadingSentencesAsync(
                    alignedSkipCount,
                    targetDeckSize,
                    cancellationToken: cancellationToken);
            }

            return ServiceResult<ReadingSessionDto>.Ok(new ReadingSessionDto
            {
                CurrentLevel = userLevel.ToString(),
                ReadingSkipCount = alignedSkipCount,
                TotalCount = maxId,
                DeckSize = targetDeckSize,
                DailyLimit = DailyReadingSentenceLimit,
                DailyUsedCount = dailyUsedCount,
                DailyRemainingCount = dailyRemainingCount,
                IsDailyLimitReached = isDailyLimitReached,
                Sentences = sentences
            });
        }

        public async Task<ServiceResult<QueuedOperationDto>> SaveReadingProgress(
            int userId,
            ReadingProgressRequestDto dto,
            CancellationToken cancellationToken = default)
        {
            if (dto == null || dto.LastReadId <= 0)
            {
                return ServiceResult<QueuedOperationDto>.ValidationError("Geçersiz okuma ilerleme verisi.");
            }

            Guid correlationId = Guid.NewGuid();
            await _publishEndpoint.Publish(new SaveReadingProgressCommand(
                correlationId,
                userId,
                dto), cancellationToken);

            return ServiceResult<QueuedOperationDto>.Accepted(new QueuedOperationDto(true, correlationId));
        }

        public async Task<ServiceResult<ReadingAdjustResponseDto>> AdjustReadingLevel(
            int userId,
            ReadingAdjustRequestDto dto,
            CancellationToken cancellationToken = default)
        {
            string normalizedDirection = (dto?.Direction ?? string.Empty).Trim().ToLowerInvariant();
            if (dto == null ||
                dto.CurrentCardId <= 0 ||
                normalizedDirection is not ("easier" or "harder"))
            {
                return ServiceResult<ReadingAdjustResponseDto>.ValidationError("Geçersiz okuma seviye ayar isteği.");
            }

            DateTime today = DateTime.UtcNow.Date;
            var settings = await _userProgressRepository.GetProgressSettingsAsync(
                userId,
                cancellationToken: cancellationToken);
            bool settingsChanged = ResetDailyReadingIfNeeded(settings, today);

            if (settings.DailyReadingCount >= DailyReadingSentenceLimit)
            {
                if (settingsChanged)
                {
                    await _userProgressRepository.SaveChangesAsync(cancellationToken);
                }

                return ServiceResult<ReadingAdjustResponseDto>.Forbidden(
                    $"Günlük {DailyReadingSentenceLimit} cümlelik okuma pratiği sınırına ulaştın. Daha fazlası için Premium'a yükselt.");
            }

            settings.DailyReadingCount += 1;
            var (dailyUsedCount, dailyRemainingCount, isDailyLimitReached) = GetDailyReadingQuota(settings);

            int remainingCount = Math.Clamp(dto.RemainingCount, 0, dailyRemainingCount);
            string previousLevel = settings.UserLevel;

            int maxId = await _practiceRepository.GetMaxReadingSentenceIdAsync(cancellationToken);
            int effectiveMaxId = maxId > 0 ? maxId : ReadingLevelRanges.TotalSentenceCount;

            bool isEasier = normalizedDirection == "easier";
            var (newSkipCount, delta, newLevel) = ReadingLevelRanges.CalculateAdjustedSkipCount(
                settings.ReadingSkipCount,
                dto.CurrentCardId,
                isEasier,
                remainingCount,
                effectiveMaxId);

            string newLevelName = newLevel.ToString();
            bool levelChanged = !string.Equals(previousLevel, newLevelName, StringComparison.OrdinalIgnoreCase);

            settings.ReadingSkipCount = newSkipCount;
            settings.UserLevel = newLevelName;
            await _userProgressRepository.SaveChangesAsync(cancellationToken);

            var nextSentences = remainingCount > 0
                ? await LoadGroupedReadingSentencesAsync(
                    newSkipCount,
                    remainingCount,
                    cancellationToken: cancellationToken)
                : new List<ReadingSentenceDto>();

            return ServiceResult<ReadingAdjustResponseDto>.Ok(new ReadingAdjustResponseDto
            {
                PreviousLevel = previousLevel,
                CurrentLevel = newLevelName,
                LevelChanged = levelChanged,
                ReadingSkipCount = newSkipCount,
                Delta = delta,
                DailyLimit = DailyReadingSentenceLimit,
                DailyUsedCount = dailyUsedCount,
                DailyRemainingCount = dailyRemainingCount,
                IsDailyLimitReached = isDailyLimitReached,
                Message = BuildReadingAdjustmentMessage(isEasier, delta, newLevelName, levelChanged),
                Sentences = nextSentences
            });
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

        private static (int usedCount, int remainingCount, bool isLimitReached) GetDailyReadingQuota(
            UserProgressSettings settings)
        {
            int usedCount = Math.Clamp(settings.DailyReadingCount, 0, DailyReadingSentenceLimit);
            int remainingCount = Math.Max(0, DailyReadingSentenceLimit - usedCount);
            return (usedCount, remainingCount, remainingCount == 0);
        }

        public async Task<ServiceResult<ReadingLibrarySamplesDto>> GetReadingLibrarySamples(
            CancellationToken cancellationToken = default)
        {
            const int sampleSize = 15;
            int maxId = await _practiceRepository.GetMaxReadingSentenceIdAsync(cancellationToken);
            if (maxId <= 0)
            {
                return ServiceResult<ReadingLibrarySamplesDto>.Ok(new ReadingLibrarySamplesDto
                {
                    TotalCount = 0,
                    SampleSize = sampleSize,
                    Sections = new List<ReadingLibrarySectionDto>()
                });
            }

            int quarterAfterId = Math.Max(0, (maxId / 4) - 1);
            int halfAfterId = Math.Max(0, (maxId / 2) - 1);

            var startSentences = await LoadGroupedReadingSentencesAsync(0, sampleSize, useFirstId: true, cancellationToken);
            var quarterSentences = await LoadGroupedReadingSentencesAsync(quarterAfterId, sampleSize, useFirstId: true, cancellationToken);
            var halfSentences = await LoadGroupedReadingSentencesAsync(halfAfterId, sampleSize, useFirstId: true, cancellationToken);
            var endSentences = await LoadLastGroupedReadingSentencesAsync(sampleSize, cancellationToken);

            var sections = new List<ReadingLibrarySectionDto>();
            int highestIncludedId = 0;

            void TryAddSection(
                string key,
                string title,
                string subtitle,
                List<ReadingSentenceDto> candidates)
            {
                var filtered = candidates
                    .Where(sentence => sentence.Id > highestIncludedId)
                    .ToList();

                if (filtered.Count == 0)
                {
                    return;
                }

                highestIncludedId = filtered[^1].Id;
                sections.Add(new ReadingLibrarySectionDto
                {
                    Key = key,
                    Title = title,
                    Subtitle = subtitle,
                    Sentences = filtered
                });
            }

            TryAddSection("start", "Başlangıç · İlk 15", "En temel günlük ifadeler", startSentences);
            TryAddSection("quarter", "1. Çeyrek · %25", "Kısa günlük konuşma cümleleri", quarterSentences);
            TryAddSection("half", "Yarısı · %50", "Orta seviye cümle yapıları", halfSentences);
            TryAddSection("end", "Son · İleri Seviye", "En uzun ve kapsamlı cümleler", endSentences);

            return ServiceResult<ReadingLibrarySamplesDto>.Ok(new ReadingLibrarySamplesDto
            {
                TotalCount = maxId,
                SampleSize = sampleSize,
                Sections = sections
            });
        }

        private async Task<List<ReadingSentenceDto>> LoadGroupedReadingSentencesAsync(
            int afterId,
            int targetCount,
            bool useFirstId = false,
            CancellationToken cancellationToken = default)
        {
            if (targetCount <= 0)
            {
                return new List<ReadingSentenceDto>();
            }

            const int maxBatchFetches = 15;
            int batchSize = Math.Clamp(targetCount * 4, 40, 120);
            int cursorId = afterId;

            var groups = new List<ReadingSentenceGroup>(targetCount);
            var groupByEnglish = new Dictionary<string, ReadingSentenceGroup>(StringComparer.OrdinalIgnoreCase);

            for (int fetchIndex = 0; fetchIndex < maxBatchFetches; fetchIndex++)
            {
                var batch = await _practiceRepository.GetReadingSentencesAfterIdAsync(cursorId, batchSize, cancellationToken);
                if (batch.Count == 0)
                {
                    break;
                }

                bool reachedNextDistinctSentence = false;

                foreach (var row in batch)
                {
                    cursorId = row.Id;

                    string english = (row.En ?? string.Empty).Trim();
                    string turkish = (row.Tr ?? string.Empty).Trim();

                    if (string.IsNullOrEmpty(english))
                    {
                        if (groups.Count > 0)
                        {
                            groups[^1].MaxConsumedId = row.Id;
                        }

                        continue;
                    }

                    if (groupByEnglish.TryGetValue(english, out var existingGroup))
                    {
                        existingGroup.AddTranslation(turkish);
                        groups[^1].MaxConsumedId = row.Id;
                        continue;
                    }

                    if (groups.Count >= targetCount)
                    {
                        reachedNextDistinctSentence = true;
                        break;
                    }

                    var newGroup = new ReadingSentenceGroup(row.Id, english);
                    newGroup.AddTranslation(turkish);
                    groups.Add(newGroup);
                    groupByEnglish[english] = newGroup;
                }

                if (reachedNextDistinctSentence || batch.Count < batchSize)
                {
                    break;
                }
            }

            return MapReadingSentences(groups, useFirstId);
        }

        private async Task<List<ReadingSentenceDto>> LoadLastGroupedReadingSentencesAsync(
            int targetCount,
            CancellationToken cancellationToken = default)
        {
            if (targetCount <= 0)
            {
                return new List<ReadingSentenceDto>();
            }

            int fetchCount = Math.Clamp(targetCount * 4, 45, 120);
            var tailRows = await _practiceRepository.GetLastReadingSentencesAsync(fetchCount, cancellationToken);
            if (tailRows.Count == 0)
            {
                return new List<ReadingSentenceDto>();
            }

            tailRows.Reverse();

            var groups = new List<ReadingSentenceGroup>();
            var groupByEnglish = new Dictionary<string, ReadingSentenceGroup>(StringComparer.OrdinalIgnoreCase);

            foreach (var row in tailRows)
            {
                string english = (row.En ?? string.Empty).Trim();
                string turkish = (row.Tr ?? string.Empty).Trim();

                if (string.IsNullOrEmpty(english))
                {
                    continue;
                }

                if (groupByEnglish.TryGetValue(english, out var existingGroup))
                {
                    existingGroup.AddTranslation(turkish);
                    existingGroup.MaxConsumedId = row.Id;
                    continue;
                }

                var newGroup = new ReadingSentenceGroup(row.Id, english);
                newGroup.AddTranslation(turkish);
                groups.Add(newGroup);
                groupByEnglish[english] = newGroup;
            }

            var lastGroups = groups.Count > targetCount
                ? groups.Skip(groups.Count - targetCount)
                : groups;

            return MapReadingSentences(lastGroups, useFirstId: false);
        }

        private static List<ReadingSentenceDto> MapReadingSentences(
            IEnumerable<ReadingSentenceGroup> groups,
            bool useFirstId = false)
        {
            return groups.Select(group =>
            {
                int displayId = useFirstId ? group.FirstId : group.MaxConsumedId;
                return new ReadingSentenceDto
                {
                    Id = displayId,
                    En = group.En,
                    Tr = string.Join("\n", group.Translations),
                    Level = ReadingLevelRanges.GetLevelForId(displayId).ToString()
                };
            }).ToList();
        }

        private static string BuildReadingAdjustmentMessage(
            bool isEasier,
            int delta,
            string newLevel,
            bool levelChanged)
        {
            var trCulture = CultureInfo.GetCultureInfo("tr-TR");
            string absDeltaText = Math.Abs(delta).ToString("N0", trCulture);

            if (delta == 0)
            {
                return isEasier
                    ? $"En ileri konumdasın ({newLevel})."
                    : $"En başlangıç konumdasın ({newLevel}).";
            }

            if (levelChanged)
            {
                return isEasier
                    ? $"Çok kolay işaretlendi · +{absDeltaText} cümle ileri gidildi, seviye {newLevel} oldu."
                    : $"Zorlandı işaretlendi · -{absDeltaText} cümle geri gidildi, seviye {newLevel} oldu.";
            }

            return isEasier
                ? $"Çok kolay işaretlendi · +{absDeltaText} cümle ileri geçildi ({newLevel})."
                : $"Zorlandı işaretlendi · -{absDeltaText} cümle geri geçildi ({newLevel}).";
        }

        private async Task<PracticeDistractorPools> LoadDistractorPoolsAsync(
            IReadOnlyCollection<PracticeQuestionPlan> plans,
            CancellationToken cancellationToken)
        {
            var englishWords = new Dictionary<string, IReadOnlyCollection<string>>(StringComparer.OrdinalIgnoreCase);
            var turkishWords = new Dictionary<string, IReadOnlyCollection<string>>(StringComparer.OrdinalIgnoreCase);
            var englishSentences = new Dictionary<string, IReadOnlyCollection<string>>(StringComparer.OrdinalIgnoreCase);
            var turkishSentences = new Dictionary<string, IReadOnlyCollection<string>>(StringComparer.OrdinalIgnoreCase);

            foreach (var levelGroup in plans.GroupBy(plan => plan.Word.Level))
            {
                string level = levelGroup.Key;

                if (levelGroup.Any(plan => plan.Variant == 0))
                {
                    string[] exclusions = levelGroup
                        .Where(plan => plan.Variant == 0)
                        .Select(plan => plan.Word.TurkishWord)
                        .ToArray();
                    turkishWords[level] = await _practiceRepository.GetRandomTurkishWordDistractorsAsync(
                        level,
                        exclusions,
                        DistractorPoolSize,
                        cancellationToken);
                }

                if (levelGroup.Any(plan => plan.Variant is 1 or 3))
                {
                    string[] exclusions = levelGroup
                        .Where(plan => plan.Variant is 1 or 3)
                        .Select(plan => plan.Word.EnglishWord)
                        .ToArray();
                    englishWords[level] = await _practiceRepository.GetRandomEnglishWordDistractorsAsync(
                        level,
                        exclusions,
                        DistractorPoolSize,
                        cancellationToken);
                }

                if (levelGroup.Any(plan => plan.Variant == 2))
                {
                    string[] exclusions = levelGroup
                        .Where(plan => plan.Variant == 2)
                        .Select(plan => plan.Word.TurkishSample ?? plan.Word.TurkishWord)
                        .ToArray();
                    turkishSentences[level] = await _practiceRepository.GetRandomTurkishSentenceDistractorsAsync(
                        level,
                        exclusions,
                        DistractorPoolSize,
                        cancellationToken);
                }

                bool needsEnglishSentenceFallback =
                    levelGroup.Any(plan =>
                        plan.Variant == 3 &&
                        (englishWords.GetValueOrDefault(level)?.Count ?? 0) < DistractorCount ||
                        (plan.Variant == 3 &&
                         !CanSubstituteTargetWord(plan.Word.EnglishSample, plan.Word.EnglishWord)));

                if (needsEnglishSentenceFallback)
                {
                    string[] exclusions = levelGroup
                        .Where(plan => plan.Variant == 3)
                        .Select(plan => plan.Word.EnglishSample ?? plan.Word.EnglishWord)
                        .ToArray();
                    englishSentences[level] = await _practiceRepository.GetRandomEnglishSentenceDistractorsAsync(
                        level,
                        exclusions,
                        DistractorPoolSize,
                        cancellationToken);
                }
            }

            return new PracticeDistractorPools(
                englishWords,
                turkishWords,
                englishSentences,
                turkishSentences);
        }

        private static PracticeQuestionDto BuildQuestion(
            PracticeQuestionPlan plan,
            PracticeDistractorPools pools)
        {
            return plan.Variant switch
            {
                0 => BuildEnglishWordQuestion(plan.Word, GetPool(pools.TurkishWords, plan.Word.Level)),
                1 => BuildTurkishWordQuestion(plan.Word, GetPool(pools.EnglishWords, plan.Word.Level)),
                2 => BuildEnglishSentenceQuestion(plan.Word, GetPool(pools.TurkishSentences, plan.Word.Level)),
                _ => BuildTurkishSentenceQuestion(
                    plan.Word,
                    GetPool(pools.EnglishWords, plan.Word.Level),
                    GetPool(pools.EnglishSentences, plan.Word.Level))
            };
        }

        private static IReadOnlyCollection<string> GetPool(
            IReadOnlyDictionary<string, IReadOnlyCollection<string>> pools,
            string level)
        {
            return pools.TryGetValue(level, out var pool) ? pool : [];
        }

        private static PracticeQuestionDto BuildEnglishWordQuestion(
            PracticeWordSource word,
            IEnumerable<string> distractors)
        {
            var (correctChoiceId, choices) = BuildChoices(word.TurkishWord, distractors);

            return new PracticeQuestionDto
            {
                WordId = word.WordId,
                QuestionType = "eng-to-tur",
                Instruction = "Kelimenin Türkçe karşılığını seç.",
                Prompt = word.EnglishWord,
                CorrectChoiceId = correctChoiceId,
                Choices = choices
            };
        }

        private static PracticeQuestionDto BuildTurkishWordQuestion(
            PracticeWordSource word,
            IEnumerable<string> distractors)
        {
            var (correctChoiceId, choices) = BuildChoices(word.EnglishWord, distractors);

            return new PracticeQuestionDto
            {
                WordId = word.WordId,
                QuestionType = "tur-to-eng",
                Instruction = "Kelimenin İngilizcesini seç.",
                Prompt = word.TurkishWord,
                CorrectChoiceId = correctChoiceId,
                Choices = choices
            };
        }

        private static PracticeQuestionDto BuildEnglishSentenceQuestion(
            PracticeWordSource word,
            IEnumerable<string> distractors)
        {
            string correctText = word.TurkishSample ?? word.TurkishWord;
            var (correctChoiceId, choices) = BuildChoices(
                correctText,
                distractors);

            return new PracticeQuestionDto
            {
                WordId = word.WordId,
                QuestionType = "eng-sentence-to-tur-sentence",
                Instruction = "Bu cümlenin Türkçe karşılığını seç.",
                Prompt = word.EnglishSample ?? word.EnglishWord,
                CorrectChoiceId = correctChoiceId,
                Choices = choices
            };
        }

        private static PracticeQuestionDto BuildTurkishSentenceQuestion(
            PracticeWordSource word,
            IEnumerable<string> englishWordDistractors,
            IEnumerable<string> fallbackSentenceDistractors)
        {
            string correctText = word.EnglishSample ?? word.EnglishWord;
            List<string> substitutedDistractors = BuildWordSubstitutedSentenceDistractors(
                correctText,
                word.EnglishWord,
                englishWordDistractors);

            IEnumerable<string> distractors = substitutedDistractors.Count >= DistractorCount
                ? substitutedDistractors
                : substitutedDistractors.Concat(fallbackSentenceDistractors);

            var (correctChoiceId, choices) = BuildChoices(
                correctText,
                distractors);

            return new PracticeQuestionDto
            {
                WordId = word.WordId,
                QuestionType = "tur-sentence-to-eng-sentence",
                Instruction = "Bu cümlenin İngilizce karşılığını seç.",
                Prompt = word.TurkishSample ?? word.TurkishWord,
                CorrectChoiceId = correctChoiceId,
                Choices = choices
            };
        }

        private static bool CanSubstituteTargetWord(string? sentence, string targetWord)
        {
            return TryCreateTargetWordRegex(sentence, targetWord, out _);
        }

        private static List<string> BuildWordSubstitutedSentenceDistractors(
            string sentence,
            string targetWord,
            IEnumerable<string> replacementWordPool)
        {
            if (!TryCreateTargetWordRegex(sentence, targetWord, out Regex? matcher) || matcher == null)
            {
                return [];
            }

            var results = new List<string>(DistractorCount);
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { sentence };

            foreach (string candidateWord in Shuffle(replacementWordPool))
            {
                string trimmedReplacement = candidateWord.Trim();
                if (string.IsNullOrWhiteSpace(trimmedReplacement) ||
                    string.Equals(trimmedReplacement, targetWord.Trim(), StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                string mutatedSentence = matcher.Replace(
                    sentence,
                    match => MatchCasing(trimmedReplacement, match.Value));

                if (seen.Add(mutatedSentence))
                {
                    results.Add(mutatedSentence);
                    if (results.Count == DistractorCount)
                    {
                        break;
                    }
                }
            }

            return results;
        }

        private static readonly TimeSpan RegexMatchTimeout = TimeSpan.FromMilliseconds(250);

        private static bool TryCreateTargetWordRegex(
            string? sentence,
            string targetWord,
            out Regex? matcher)
        {
            matcher = null;
            string trimmedTarget = targetWord?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(sentence) || string.IsNullOrWhiteSpace(trimmedTarget))
            {
                return false;
            }

            Regex exactRegex = new(
                $@"(?<![A-Za-z]){Regex.Escape(trimmedTarget)}(?![A-Za-z])",
                RegexOptions.IgnoreCase | RegexOptions.CultureInvariant,
                RegexMatchTimeout);

            if (exactRegex.IsMatch(sentence))
            {
                matcher = exactRegex;
                return true;
            }

            if (trimmedTarget.Length < 3)
            {
                return false;
            }

            string escapedTarget = Regex.Escape(trimmedTarget);
            Regex suffixRegex = new(
                $@"(?<![A-Za-z]){escapedTarget}(?:s|es|ed|ing|d|er|est|ly)(?![A-Za-z])",
                RegexOptions.IgnoreCase | RegexOptions.CultureInvariant,
                RegexMatchTimeout);

            if (suffixRegex.IsMatch(sentence))
            {
                matcher = suffixRegex;
                return true;
            }

            if (trimmedTarget.Length >= 4 && trimmedTarget.EndsWith("e", StringComparison.OrdinalIgnoreCase))
            {
                string stem = Regex.Escape(trimmedTarget[..^1]);
                Regex silentERegex = new(
                    $@"(?<![A-Za-z]){stem}(?:ing|ed|er|est|d)(?![A-Za-z])",
                    RegexOptions.IgnoreCase | RegexOptions.CultureInvariant,
                    RegexMatchTimeout);

                if (silentERegex.IsMatch(sentence))
                {
                    matcher = silentERegex;
                    return true;
                }
            }

            if (trimmedTarget.Length >= 4 && trimmedTarget.EndsWith("y", StringComparison.OrdinalIgnoreCase))
            {
                string stem = Regex.Escape(trimmedTarget[..^1]);
                Regex trailingYRegex = new(
                    $@"(?<![A-Za-z]){stem}(?:ies|ied|ier|iest|ily)(?![A-Za-z])",
                    RegexOptions.IgnoreCase | RegexOptions.CultureInvariant,
                    RegexMatchTimeout);

                if (trailingYRegex.IsMatch(sentence))
                {
                    matcher = trailingYRegex;
                    return true;
                }
            }

            return false;
        }

        private static string MatchCasing(string replacement, string original)
        {
            if (string.IsNullOrEmpty(original) || string.IsNullOrEmpty(replacement))
            {
                return replacement;
            }

            if (original.All(character => !char.IsLetter(character) || char.IsUpper(character)))
            {
                return replacement.ToUpper(CultureInfo.InvariantCulture);
            }

            if (char.IsUpper(original[0]))
            {
                return char.ToUpper(replacement[0], CultureInfo.InvariantCulture) +
                       replacement[1..].ToLower(CultureInfo.InvariantCulture);
            }

            return replacement.ToLower(CultureInfo.InvariantCulture);
        }

        private static (string correctChoiceId, List<PracticeChoiceDto> choices) BuildChoices(
            string correctText,
            IEnumerable<string> distractors)
        {
            var filteredDistractors = distractors
                .Where(text => !string.IsNullOrWhiteSpace(text))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .Where(text => !string.Equals(text, correctText, StringComparison.OrdinalIgnoreCase))
                .Take(3)
                .ToList();

            string correctChoiceId = $"choice-{Guid.NewGuid():N}";
            var choices = filteredDistractors
                .Select(text => new PracticeChoiceDto
                {
                    Id = $"choice-{Guid.NewGuid():N}",
                    Text = text
                })
                .ToList();

            choices.Add(new PracticeChoiceDto
            {
                Id = correctChoiceId,
                Text = correctText
            });

            return (correctChoiceId, Shuffle(choices));
        }

        private static string GetModeTitle(string mode) => mode switch
        {
            "daily" => "Günün pratiği",
            "learning" => "Öğrenmekte olduklarım",
            "learned" => "Öğrendiklerimin pratiği",
            _ => "Pratik"
        };

        private static string GetModeDescription(string mode) => mode switch
        {
            "daily" => "Bugün doğru cevapladığın veya yakında tekrar edeceğin kelimelerden hazırlandı.",
            "learning" => "Henüz tamamlanmamış kelimelerinden rastgele pratik hazırlandı.",
            "learned" => "Tamamlanmış kelimelerinden hızlı bir tekrar hazırlandı.",
            _ => "Kelime pratiği"
        };

        private static string GetSessionDescription(string mode, int questionCount)
        {
            if (mode == "learned" && questionCount == 0)
            {
                return LearnedPracticeEmptyDescription;
            }

            return GetModeDescription(mode);
        }

        private static List<T> Shuffle<T>(IEnumerable<T> source)
        {
            return source.OrderBy(_ => Random.Shared.Next()).ToList();
        }

        private static bool HasSamples(PracticeWordSource word)
        {
            return !string.IsNullOrWhiteSpace(word.EnglishSample) &&
                   !string.IsNullOrWhiteSpace(word.TurkishSample);
        }

        private sealed class ReadingSentenceGroup
        {
            private static readonly StringComparer TurkishIgnoreCaseComparer =
                StringComparer.Create(CultureInfo.GetCultureInfo("tr-TR"), ignoreCase: true);

            private readonly HashSet<string> _seenTranslations = new(TurkishIgnoreCaseComparer);

            public ReadingSentenceGroup(int id, string en)
            {
                FirstId = id;
                MaxConsumedId = id;
                En = en;
            }

            public int FirstId { get; }
            public int MaxConsumedId { get; set; }
            public string En { get; }
            public List<string> Translations { get; } = new();

            public void AddTranslation(string translation)
            {
                if (!string.IsNullOrWhiteSpace(translation) && _seenTranslations.Add(translation))
                {
                    Translations.Add(translation);
                }
            }
        }

        private sealed record PracticeQuestionPlan(PracticeWordSource Word, int Variant);

        private sealed record PracticeDistractorPools(
            IReadOnlyDictionary<string, IReadOnlyCollection<string>> EnglishWords,
            IReadOnlyDictionary<string, IReadOnlyCollection<string>> TurkishWords,
            IReadOnlyDictionary<string, IReadOnlyCollection<string>> EnglishSentences,
            IReadOnlyDictionary<string, IReadOnlyCollection<string>> TurkishSentences);

        private sealed record PracticeWordSource(
            int WordId,
            string EnglishWord,
            string TurkishWord,
            string Level,
            string? EnglishSample,
            string? TurkishSample
        );
    }
}
