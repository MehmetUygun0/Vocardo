using Backend.Models;

namespace Backend.Repositories.IRepositories
{
    public interface IUserRepository : IBaseRepository
    {
        Task<User?> GetByEmailAsync(string email, CancellationToken cancellationToken = default);
        Task<User?> GetByUserNameAsync(string userName, CancellationToken cancellationToken = default);
        Task<User?> GetByGoogleSubjectAsync(string googleSubject, CancellationToken cancellationToken = default);
        Task<User?> GetByRefreshTokenHashAsync(string refreshTokenHash, CancellationToken cancellationToken = default);
        Task<bool> RotateRefreshTokenAsync(
            int userId,
            string expectedRefreshTokenHash,
            string newRefreshTokenHash,
            DateTime newExpiryTime,
            DateTime validAtUtc,
            CancellationToken cancellationToken = default);
        Task<List<UserWordProgress>> GetLearnedWordProgressesWithWordsAsync(int userId, CancellationToken cancellationToken = default);
        Task<List<UserPasswordHistory>> GetPasswordHistoryAsync(int userId, CancellationToken cancellationToken = default);
        Task<bool> HasPasswordHistoryAsync(int userId, CancellationToken cancellationToken = default);
        Task RegisterUserAsync(
            User user,
            List<SkipCountsOfUsers> skipCountsOfUsers,
            UserProgressSettings progressSettings,
            UserPasswordHistory? passwordHistory,
            CancellationToken cancellationToken = default);
        Task AddUserAsync(User user, CancellationToken cancellationToken = default);
        Task AddPasswordHistoryAsync(UserPasswordHistory passwordHistory, CancellationToken cancellationToken = default);
        void RemovePasswordHistories(IEnumerable<UserPasswordHistory> passwordHistories);
        Task<bool> DeleteAccountAsync(int userId, CancellationToken cancellationToken = default);
    }
}
