using Backend.Models;

namespace Backend.Repositories.IRepositories
{
    public interface IUserProgressRepository : IBaseRepository
    {
        Task UpdateSkipCountsOfUsersSettingsAsync(int userId, int value, string levelStep, CancellationToken cancellationToken = default);
        Task<Dictionary<int, UserWordProgress>> GetUserWordProgressesByWordIdsAsync(int userId, List<int> wordIds, CancellationToken cancellationToken = default);
        Task AddUserWordProgressesAsync(List<UserWordProgress> progresses, CancellationToken cancellationToken = default);
        Task<UserDailyActivity?> GetDailyActivityAsync(int userId, DateTime activityDate, CancellationToken cancellationToken = default);
        Task<DateTime?> GetLatestActivityDateAsync(int userId, CancellationToken cancellationToken = default);
        Task AddDailyActivityAsync(UserDailyActivity dailyActivity, CancellationToken cancellationToken = default);
    }
}
