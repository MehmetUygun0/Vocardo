using Backend.Models;

namespace Backend.Repositories.IRepositories
{
    public interface IDashboardRepository : IBaseRepository
    {
        Task<List<UserDailyActivity>> GetDailyActivitiesAsync(int userId, DateTime fromDate, DateTime toDate, CancellationToken cancellationToken = default);
        Task<int> CountWordsAtLevelAsync(string level, CancellationToken cancellationToken = default);
        Task ResetCurrentStreakAsync(int userId, CancellationToken cancellationToken = default);
    }
}
