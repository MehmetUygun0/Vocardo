using Backend.Data;
using Backend.Models;
using Backend.Repositories.IRepositories;
using Microsoft.EntityFrameworkCore;

namespace Backend.Repositories
{
    public class DashboardRepository : BaseRepository, IDashboardRepository
    {
        public DashboardRepository(AppDbContext context) : base(context)
        {
        }

        public async Task<int> CountWordsAtLevelAsync(string level, CancellationToken cancellationToken = default)
        {
            return await _context.Words
                .AsNoTracking()
                .CountAsync(word => word.Level == level, cancellationToken);
        }

        public Task<List<UserDailyActivity>> GetDailyActivitiesAsync(
            int userId,
            DateTime fromDate,
            DateTime toDate,
            CancellationToken cancellationToken = default)
        {
            return _context.UserDailyActivities
                .AsNoTracking()
                .Where(activity =>
                    activity.UserId == userId &&
                    activity.ActivityDate >= fromDate &&
                    activity.ActivityDate <= toDate)
                .OrderBy(activity => activity.ActivityDate)
                .ToListAsync(cancellationToken);
        }

        public async Task ResetCurrentStreakAsync(int userId, CancellationToken cancellationToken = default)
        {
            await _context.Users
                .Where(user => user.Id == userId && user.CurrentStreakDays != 0)
                .ExecuteUpdateAsync(
                    update => update.SetProperty(user => user.CurrentStreakDays, 0),
                    cancellationToken);
        }
    }
}
