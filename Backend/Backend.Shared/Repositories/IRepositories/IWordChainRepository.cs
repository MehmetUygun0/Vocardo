using Backend.Models;

namespace Backend.Repositories.IRepositories
{
    public interface IWordChainRepository : IBaseRepository
    {
        Task<List<string>> GetCandidateWordsAsync(int userId, CancellationToken cancellationToken = default);
        Task<StoryJob> CreateStoryJobAsync(StoryJob job, CancellationToken cancellationToken = default);
        Task<StoryJob?> GetStoryJobAsync(Guid jobId, int userId, CancellationToken cancellationToken = default);
        Task UpdateStoryJobAsync(
            Guid jobId,
            StoryJobStatus status,
            string? story,
            string? errorMessage,
            int? statusCode,
            CancellationToken cancellationToken = default);
    }
}
