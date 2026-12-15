using Backend.Data;
using Backend.Models;
using Backend.Repositories.IRepositories;
using Microsoft.EntityFrameworkCore;

namespace Backend.Repositories
{
    public class UserRepository : BaseRepository, IUserRepository
    {
        public UserRepository(AppDbContext context) : base(context)
        {
        }

        public async Task<User?> GetByEmailAsync(string email, CancellationToken cancellationToken = default)
        {
            return await _context.Users.FirstOrDefaultAsync(user => user.Email == email, cancellationToken);
        }

        public async Task<User?> GetByUserNameAsync(string userName, CancellationToken cancellationToken = default)
        {
            return await _context.Users.FirstOrDefaultAsync(user => user.UserName == userName, cancellationToken);
        }

        public async Task<User?> GetByGoogleSubjectAsync(string googleSubject, CancellationToken cancellationToken = default)
        {
            return await _context.Users.FirstOrDefaultAsync(user => user.GoogleSubject == googleSubject, cancellationToken);
        }

        public async Task<User?> GetByRefreshTokenHashAsync(string refreshTokenHash, CancellationToken cancellationToken = default)
        {
            return await _context.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(user => user.RefreshToken == refreshTokenHash, cancellationToken);
        }

        public async Task<bool> RotateRefreshTokenAsync(
            int userId,
            string expectedRefreshTokenHash,
            string newRefreshTokenHash,
            DateTime newExpiryTime,
            DateTime validAtUtc,
            CancellationToken cancellationToken = default)
        {
            int updatedRows = await _context.Users
                .Where(user =>
                    user.Id == userId &&
                    user.RefreshToken == expectedRefreshTokenHash &&
                    user.RefreshTokenExpiryTime >= validAtUtc)
                .ExecuteUpdateAsync(
                    setters => setters
                        .SetProperty(user => user.RefreshToken, newRefreshTokenHash)
                        .SetProperty(user => user.RefreshTokenExpiryTime, newExpiryTime),
                    cancellationToken);

            return updatedRows == 1;
        }

        public async Task<List<UserWordProgress>> GetLearnedWordProgressesWithWordsAsync(
            int userId,
            CancellationToken cancellationToken = default)
        {
            return await _context.UserWordProgresses
                .AsNoTracking()
                .Include(progress => progress.Word)
                .Where(progress => progress.UserId == userId && progress.IsLearned)
                .ToListAsync(cancellationToken);
        }

        public async Task<List<UserPasswordHistory>> GetPasswordHistoryAsync(
            int userId,
            CancellationToken cancellationToken = default)
        {
            return await _context.UserPasswordHistories
                .Where(history => history.UserId == userId)
                .OrderByDescending(history => history.ChangedAtUtc)
                .ThenByDescending(history => history.Id)
                .ToListAsync(cancellationToken);
        }

        public async Task<bool> HasPasswordHistoryAsync(int userId, CancellationToken cancellationToken = default)
        {
            return await _context.UserPasswordHistories
                .AnyAsync(history => history.UserId == userId, cancellationToken);
        }

        public async Task RegisterUserAsync(
            User user,
            List<SkipCountsOfUsers> skipCountsOfUsers,
            UserProgressSettings progressSettings,
            UserPasswordHistory? passwordHistory,
            CancellationToken cancellationToken = default)
        {
            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            try
            {
                await _context.Users.AddAsync(user, cancellationToken);
                await _context.SaveChangesAsync(cancellationToken);
                foreach (var skipCount in skipCountsOfUsers)
                {
                    skipCount.UserId = user.Id;
                }
                await _context.SkipCountsOfUsers.AddRangeAsync(skipCountsOfUsers, cancellationToken);

                progressSettings.UserId = user.Id;
                await _context.UserProgressSettings.AddAsync(progressSettings, cancellationToken);

                if (passwordHistory != null)
                {
                    passwordHistory.UserId = user.Id;
                    await _context.UserPasswordHistories.AddAsync(passwordHistory, cancellationToken);
                }

                await _context.SaveChangesAsync(cancellationToken);

                await transaction.CommitAsync(cancellationToken);
            }
            catch
            {
                await transaction.RollbackAsync(CancellationToken.None);
                _context.ChangeTracker.Clear();
                throw;
            }
        }

        public async Task AddUserAsync(User user, CancellationToken cancellationToken = default)
        {
            await _context.Users.AddAsync(user, cancellationToken);
        }

        public async Task AddPasswordHistoryAsync(
            UserPasswordHistory passwordHistory,
            CancellationToken cancellationToken = default)
        {
            await _context.UserPasswordHistories.AddAsync(passwordHistory, cancellationToken);
        }

        public void RemovePasswordHistories(IEnumerable<UserPasswordHistory> passwordHistories)
        {
            _context.UserPasswordHistories.RemoveRange(passwordHistories);
        }

        public async Task<bool> DeleteAccountAsync(int userId, CancellationToken cancellationToken = default)
        {
            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            await _context.UserWordProgresses
                .Where(progress => progress.UserId == userId)
                .ExecuteDeleteAsync(cancellationToken);

            await _context.SkipCountsOfUsers
                .Where(skip => skip.UserId == userId)
                .ExecuteDeleteAsync(cancellationToken);

            await _context.UserProgressSettings
                .Where(setting => setting.UserId == userId)
                .ExecuteDeleteAsync(cancellationToken);

            await _context.UserPasswordHistories
                .Where(history => history.UserId == userId)
                .ExecuteDeleteAsync(cancellationToken);

            int deletedUserCount = await _context.Users
                .Where(user => user.Id == userId)
                .ExecuteDeleteAsync(cancellationToken);

            await transaction.CommitAsync(cancellationToken);
            return deletedUserCount > 0;
        }
    }
}
