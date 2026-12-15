using Backend.Models;

namespace Backend.Repositories.IRepositories
{
    public interface IBaseRepository
    {
        Task<User?> GetUserByIdAsync(int userId, bool asNoTracking = false, CancellationToken cancellationToken = default);
        Task<UserProgressSettings> GetProgressSettingsAsync(int userId, bool asNoTracking = false, CancellationToken cancellationToken = default);
        Task<List<UserWordProgress>> GetProgressesWithWordsAsync(int userId, CancellationToken cancellationToken = default);
        Task SaveChangesAsync(CancellationToken cancellationToken = default);
    }
}
