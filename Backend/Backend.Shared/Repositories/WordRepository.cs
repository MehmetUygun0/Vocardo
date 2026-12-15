using Backend.Data;
using Backend.Models;
using Backend.Models.DTOs;
using Backend.Repositories.IRepositories;
using Microsoft.EntityFrameworkCore;

namespace Backend.Repositories
{
    public class WordRepository : BaseRepository, IWordRepository
    {
        public WordRepository(AppDbContext context) : base(context)
        {
        }

        public async Task<List<WordDto>> GetNewDailyWordAsync(
            int skip,
            int take,
            LevelStep levelStep,
            CancellationToken cancellationToken = default)
        {
            string level = levelStep.ToString();
            var words = await _context.Words
                .AsNoTracking()
                .Include(w => w.WordSamples)
                .Where(w => w.Level == level)
                .OrderBy(w => w.Id)
                .Skip(skip)
                .Take(take)
                .ToListAsync(cancellationToken);

            return ToWordDto(words);
        }

        public async Task<List<WordDto>> GetDueDailyWordsAsync(
            int userId,
            DateTime today,
            CancellationToken cancellationToken = default)
        {
            IQueryable<UserWordProgress> dueQuery = _context.UserWordProgresses
                .AsNoTracking()
                .Where(progress =>
                    progress.UserId == userId &&
                    progress.Word != null &&
                    !progress.IsLearned &&
                    progress.CurrentStep < Step.Step6 &&
                    progress.NextReviewDate != null &&
                    progress.NextReviewDate <= today);

            DateTime? earliestDueDate = await dueQuery
                .OrderBy(progress => progress.NextReviewDate)
                .Select(progress => progress.NextReviewDate)
                .FirstOrDefaultAsync(cancellationToken);

            if (earliestDueDate == null)
            {
                return new List<WordDto>();
            }

            var dueWords = await dueQuery
                .Where(progress => progress.NextReviewDate == earliestDueDate)
                .Include(progress => progress.Word)
                .ThenInclude(word => word!.WordSamples)
                .OrderBy(progress => progress.ReviewCount)
                .ThenBy(progress => progress.Id)
                .Select(progress => progress.Word!)
                .ToListAsync(cancellationToken);

            return ToWordDto(dueWords);
        }

        public async Task<List<int>> GetExistingWordIdsAsync(
            List<int> wordIds,
            CancellationToken cancellationToken = default)
        {
            return await _context.Words
                .AsNoTracking()
                .Where(word => wordIds.Contains(word.Id))
                .Select(word => word.Id)
                .ToListAsync(cancellationToken);
        }

        public async Task<LibraryWordsResponseDto> GetLibraryWordsByLevelAsync(
            int userId,
            string level,
            int limit,
            CancellationToken cancellationToken = default)
        {
            IQueryable<Word> levelWordsQuery = _context.Words
                .AsNoTracking()
                .Where(word => word.Level == level);

            int totalWordsInLevel = await levelWordsQuery.CountAsync(cancellationToken);

            var words = await levelWordsQuery
                .OrderBy(word => word.Id)
                .Take(limit)
                .ToListAsync(cancellationToken);

            var wordIds = words.Select(word => word.Id).ToList();
            var progressByWordId = wordIds.Count == 0
                ? new Dictionary<int, UserWordProgress>()
                : await _context.UserWordProgresses
                    .AsNoTracking()
                    .Where(progress => progress.UserId == userId && wordIds.Contains(progress.WordId))
                    .ToDictionaryAsync(progress => progress.WordId, cancellationToken);

            var items = words.Select(word =>
            {
                bool hasProgress = progressByWordId.TryGetValue(word.Id, out var progress);
                bool isLearned = hasProgress && progress!.IsLearned;
                int currentStep;
                if (!hasProgress)
                {
                    currentStep = 0;
                }
                else if (isLearned)
                {
                    currentStep = (int)Step.Step6;
                }
                else
                {
                    currentStep = Math.Clamp((int)progress!.CurrentStep, 0, (int)Step.Step6);
                }

                return new LibraryWordItemDto
                {
                    WordId = word.Id,
                    EngWordName = word.EngWordName,
                    TurWordName = word.TurWordName,
                    CurrentStep = currentStep,
                    HasProgress = hasProgress,
                    IsLearned = isLearned
                };
            }).ToList();

            return new LibraryWordsResponseDto
            {
                Level = level,
                TotalWordsInLevel = totalWordsInLevel,
                UnlockedLimit = limit,
                HasLockedWords = totalWordsInLevel > limit,
                Words = items
            };
        }

        private static List<WordDto> ToWordDto(List<Word> words)
        {
            var newWords = new List<WordDto>(words.Count);
            foreach (var word in words)
            {
                newWords.Add(new WordDto
                {
                    WordId = word.Id,
                    EngWordName = word.EngWordName,
                    TurWordName = word.TurWordName,
                    WordSamples = word.WordSamples?.Select(sample => new WordSampleDto
                    {
                        Id = sample.Id,
                        EngSamples = sample.EngSamples,
                        TurSamples = sample.TurSamples
                    }).ToList() ?? new List<WordSampleDto>()
                });
            }

            return newWords;
        }
    }
}
