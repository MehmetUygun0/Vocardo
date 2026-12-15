using Backend.Data;
using Backend.Models;
using Backend.Repositories.IRepositories;
using Microsoft.EntityFrameworkCore;

namespace Backend.Repositories
{
    public abstract class BaseRepository : IBaseRepository
    {
        protected readonly AppDbContext _context;

        protected BaseRepository(AppDbContext context)
        {
            _context = context;
        }

        public async Task<User?> GetUserByIdAsync(
            int userId,
            bool asNoTracking = false,
            CancellationToken cancellationToken = default)
        {
            IQueryable<User> query = _context.Users;
            if (asNoTracking)
            {
                query = query.AsNoTracking();
            }

            return await query.FirstOrDefaultAsync(user => user.Id == userId, cancellationToken);
        }

        public async Task<UserProgressSettings> GetProgressSettingsAsync(
            int userId,
            bool asNoTracking = false,
            CancellationToken cancellationToken = default)
        {
            IQueryable<UserProgressSettings> query = _context.UserProgressSettings;
            if (asNoTracking)
            {
                query = query.AsNoTracking();
            }

            var settings = await query
                .Include(x => x.SkipCountsOfUsers)
                .FirstOrDefaultAsync(setting => setting.UserId == userId, cancellationToken);

            if (settings != null)
            {
                return settings;
            }

            settings = new UserProgressSettings
            {
                UserId = userId
            };
            await _context.UserProgressSettings.AddAsync(settings, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);
            return settings;
        }

        public async Task<List<UserWordProgress>> GetProgressesWithWordsAsync(
            int userId,
            CancellationToken cancellationToken = default)
        {
            return await _context.UserWordProgresses
                .AsNoTracking()
                .Where(progress => progress.UserId == userId)
                .Include(progress => progress.Word)
                .ToListAsync(cancellationToken);
        }

        public async Task SaveChangesAsync(CancellationToken cancellationToken = default)
        {
            await _context.SaveChangesAsync(cancellationToken);
        }
    }
}
