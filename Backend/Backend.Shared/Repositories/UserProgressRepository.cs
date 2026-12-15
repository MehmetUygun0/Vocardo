using Backend.Data;
using Backend.Models;
using Backend.Repositories.IRepositories;
using Microsoft.EntityFrameworkCore;

namespace Backend.Repositories
{
    public class UserProgressRepository : BaseRepository, IUserProgressRepository
    {
        public UserProgressRepository(AppDbContext context) : base(context)
        {
        }

        public async Task UpdateSkipCountsOfUsersSettingsAsync(
            int userId,
            int value,
            string levelStep,
            CancellationToken cancellationToken = default)
        {
            if (value <= 0)
            {
                return;
            }

            int updatedRows = await _context.SkipCountsOfUsers
                .Where(x => x.UserId == userId && x.UserLevel == levelStep)
                .ExecuteUpdateAsync(
                    setters => setters.SetProperty(x => x.SkipCount, x => x.SkipCount + value),
                    cancellationToken);

            if (updatedRows == 0)
            {
                await _context.SkipCountsOfUsers.AddAsync(new SkipCountsOfUsers
                {
                    UserId = userId,
                    UserLevel = levelStep,
                    SkipCount = value
                }, cancellationToken);
                await _context.SaveChangesAsync(cancellationToken);
            }
        }

        public async Task<Dictionary<int, UserWordProgress>> GetUserWordProgressesByWordIdsAsync(
            int userId,
            List<int> wordIds,
            CancellationToken cancellationToken = default)
        {
            return await _context.UserWordProgresses
                .Where(progress => progress.UserId == userId && wordIds.Contains(progress.WordId))
                .ToDictionaryAsync(progress => progress.WordId, cancellationToken);
        }

        public async Task AddUserWordProgressesAsync(
            List<UserWordProgress> progresses,
            CancellationToken cancellationToken = default)
        {
            await _context.UserWordProgresses.AddRangeAsync(progresses, cancellationToken);
        }

        public Task<UserDailyActivity?> GetDailyActivityAsync(
            int userId,
            DateTime activityDate,
            CancellationToken cancellationToken = default)
        {
            return _context.UserDailyActivities
                .FirstOrDefaultAsync(
                    activity => activity.UserId == userId && activity.ActivityDate == activityDate,
                    cancellationToken);
        }

        public Task<DateTime?> GetLatestActivityDateAsync(int userId, CancellationToken cancellationToken = default)
        {
            return _context.UserDailyActivities
                .Where(activity => activity.UserId == userId)
                .MaxAsync(activity => (DateTime?)activity.ActivityDate, cancellationToken);
        }

        public async Task AddDailyActivityAsync(
            UserDailyActivity dailyActivity,
            CancellationToken cancellationToken = default)
        {
            await _context.UserDailyActivities.AddAsync(dailyActivity, cancellationToken);
        }
    }
}
