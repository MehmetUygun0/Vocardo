using Backend.Data;
using Backend.Models.DTOs;
using Backend.Repositories.IRepositories;
using Microsoft.EntityFrameworkCore;

namespace Backend.Repositories
{
    public class WordleRepository : BaseRepository, IWordleRepository
    {
        public WordleRepository(AppDbContext context) : base(context)
        {
        }

        public async Task<int> CountPlayableWordsAsync(
            int userId,
            int wordLength,
            CancellationToken cancellationToken = default)
        {
            return await BuildPlayableWordsQuery(userId, wordLength)
                .CountAsync(cancellationToken);
        }

        public async Task<WordleDto?> GetPlayableWordAtIndexAsync(
            int userId,
            int wordLength,
            int index,
            CancellationToken cancellationToken = default)
        {
            return await BuildPlayableWordsQuery(userId, wordLength)
                .Select(word => new WordleDto { EngWordName = word.EngWordName.Trim() })
                .Skip(index)
                .FirstOrDefaultAsync(cancellationToken);
        }

        private IQueryable<Models.Word> BuildPlayableWordsQuery(int userId, int wordLength)
        {
            return _context.UserWordProgresses
                .AsNoTracking()
                .Where(progress => progress.UserId == userId && progress.Word != null)
                .OrderBy(progress => progress.WordId)
                .Select(progress => progress.Word!)
                .Where(word =>
                    word.EngWordName.Trim().Length == wordLength &&
                    !word.EngWordName.Trim().Contains(" ") &&
                    !word.EngWordName.Trim().Contains("-"));
        }
    }
}
