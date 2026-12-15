using Backend.Models.DTOs;

namespace Backend.Services.IServices
{
    public interface IWordChainService
    {
        Task<ServiceResult<WordChainJobCreatedDto>> GetWordChain(int userId, CancellationToken cancellationToken = default);
        Task<ServiceResult<StoryJobStatusDto>> GetStoryJob(int userId, Guid jobId, CancellationToken cancellationToken = default);
    }
}
