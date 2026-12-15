using Backend.Models;

namespace Backend.Repositories.IRepositories
{
    public interface IPracticeRepository : IBaseRepository
    {
        Task<List<UserWordProgress>> GetProgressItemsByModeAsync(
            int userId,
            string normalizedMode,
            DateTime today,
            DateTime twoDaysLater,
            int takeCount,
            CancellationToken cancellationToken = default);

        Task<List<string>> GetRandomEnglishWordDistractorsAsync(
            string level,
            IReadOnlyCollection<string> excludedTexts,
            int takeCount,
            CancellationToken cancellationToken = default);

        Task<List<string>> GetRandomTurkishWordDistractorsAsync(
            string level,
            IReadOnlyCollection<string> excludedTexts,
            int takeCount,
            CancellationToken cancellationToken = default);

        Task<List<string>> GetRandomEnglishSentenceDistractorsAsync(
            string level,
            IReadOnlyCollection<string> excludedTexts,
            int takeCount,
            CancellationToken cancellationToken = default);

        Task<List<string>> GetRandomTurkishSentenceDistractorsAsync(
            string level,
            IReadOnlyCollection<string> excludedTexts,
            int takeCount,
            CancellationToken cancellationToken = default);

        Task<List<Tr2En>> GetReadingSentencesAfterIdAsync(int afterId, int takeCount, CancellationToken cancellationToken = default);

        Task<List<Tr2En>> GetLastReadingSentencesAsync(int takeCount, CancellationToken cancellationToken = default);

        Task<int> GetMaxReadingSentenceIdAsync(CancellationToken cancellationToken = default);
    }
}
