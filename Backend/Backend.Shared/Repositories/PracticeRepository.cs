using Backend.Data;
using Backend.Models;
using Backend.Repositories.IRepositories;
using Microsoft.EntityFrameworkCore;

namespace Backend.Repositories
{
    public class PracticeRepository : BaseRepository, IPracticeRepository
    {
        public PracticeRepository(AppDbContext context) : base(context)
        {
        }

        public async Task<List<UserWordProgress>> GetProgressItemsByModeAsync(
            int userId,
            string normalizedMode,
            DateTime today,
            DateTime twoDaysLater,
            int takeCount,
            CancellationToken cancellationToken = default)
        {
            IQueryable<UserWordProgress> baseQuery = _context.UserWordProgresses
                .AsNoTracking()
                .Where(progress => progress.UserId == userId)
                .Include(progress => progress.Word)
                .ThenInclude(word => word!.WordSamples);

            IQueryable<UserWordProgress> filteredQuery = normalizedMode switch
            {
                "daily" => baseQuery.Where(progress =>
                    (progress.LastCorrectDate.HasValue && progress.LastCorrectDate.Value.Date == today) ||
                    (!progress.IsLearned &&
                     progress.CurrentStep < Step.Step6 &&
                     progress.NextReviewDate.HasValue &&
                     progress.NextReviewDate.Value.Date == twoDaysLater)),
                "learning" => baseQuery.Where(progress => !progress.IsLearned && progress.CurrentStep < Step.Step6),
                "learned" => baseQuery.Where(progress => progress.IsLearned || progress.CurrentStep >= Step.Step6),
                _ => baseQuery.Where(_ => false)
            };

            return await filteredQuery
                .Where(progress => progress.Word != null)
                .OrderBy(_ => Guid.NewGuid())
                .Take(takeCount)
                .ToListAsync(cancellationToken);
        }

        public Task<List<string>> GetRandomEnglishWordDistractorsAsync(
            string level,
            IReadOnlyCollection<string> excludedTexts,
            int takeCount,
            CancellationToken cancellationToken = default)
        {
            var query = _context.Words
                .AsNoTracking()
                .Where(word => word.Level == level)
                .Select(word => word.EngWordName);

            return GetRandomDistractorsAsync(query, excludedTexts, takeCount, cancellationToken);
        }

        public Task<List<string>> GetRandomTurkishWordDistractorsAsync(
            string level,
            IReadOnlyCollection<string> excludedTexts,
            int takeCount,
            CancellationToken cancellationToken = default)
        {
            var query = _context.Words
                .AsNoTracking()
                .Where(word => word.Level == level)
                .Select(word => word.TurWordName);

            return GetRandomDistractorsAsync(query, excludedTexts, takeCount, cancellationToken);
        }

        public Task<List<string>> GetRandomEnglishSentenceDistractorsAsync(
            string level,
            IReadOnlyCollection<string> excludedTexts,
            int takeCount,
            CancellationToken cancellationToken = default)
        {
            var query = _context.Words
                .AsNoTracking()
                .Where(word => word.Level == level)
                .SelectMany(word => word.WordSamples.Select(sample => sample.EngSamples));

            return GetRandomDistractorsAsync(query, excludedTexts, takeCount, cancellationToken);
        }

        public Task<List<string>> GetRandomTurkishSentenceDistractorsAsync(
            string level,
            IReadOnlyCollection<string> excludedTexts,
            int takeCount,
            CancellationToken cancellationToken = default)
        {
            var query = _context.Words
                .AsNoTracking()
                .Where(word => word.Level == level)
                .SelectMany(word => word.WordSamples.Select(sample => sample.TurSamples));

            return GetRandomDistractorsAsync(query, excludedTexts, takeCount, cancellationToken);
        }

        public Task<List<Tr2En>> GetReadingSentencesAfterIdAsync(
            int afterId,
            int takeCount,
            CancellationToken cancellationToken = default)
        {
            return _context.Tr2En
                .AsNoTracking()
                .Where(item => item.Id > afterId)
                .OrderBy(item => item.Id)
                .Take(takeCount)
                .ToListAsync(cancellationToken);
        }

        public Task<List<Tr2En>> GetLastReadingSentencesAsync(
            int takeCount,
            CancellationToken cancellationToken = default)
        {
            return _context.Tr2En
                .AsNoTracking()
                .OrderByDescending(item => item.Id)
                .Take(takeCount)
                .ToListAsync(cancellationToken);
        }

        public Task<int> GetMaxReadingSentenceIdAsync(CancellationToken cancellationToken = default)
        {
            return _context.Tr2En
                .AsNoTracking()
                .OrderByDescending(item => item.Id)
                .Select(item => item.Id)
                .FirstOrDefaultAsync(cancellationToken);
        }

        private static Task<List<string>> GetRandomDistractorsAsync(
            IQueryable<string> query,
            IReadOnlyCollection<string> excludedTexts,
            int takeCount,
            CancellationToken cancellationToken)
        {
            string[] exclusions = excludedTexts
                .Where(text => !string.IsNullOrWhiteSpace(text))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToArray();

            return query
                .Where(text => text != "" && !exclusions.Contains(text))
                .Distinct()
                .OrderBy(_ => Guid.NewGuid())
                .Take(takeCount)
                .ToListAsync(cancellationToken);
        }
    }
}
