using Backend.Models.DTOs;

namespace Backend.Services.IServices
{
    public interface IPracticeService
    {
        Task<ServiceResult<PracticeSessionDto>> GetSession(int userId, string mode, CancellationToken cancellationToken = default);
        Task<ServiceResult<QueuedOperationDto>> SaveActivity(int userId, PracticeActivityDto dto, CancellationToken cancellationToken = default);
        Task<ServiceResult<ReadingSessionDto>> GetReadingSession(int userId, CancellationToken cancellationToken = default);
        Task<ServiceResult<ReadingLibrarySamplesDto>> GetReadingLibrarySamples(CancellationToken cancellationToken = default);
        Task<ServiceResult<QueuedOperationDto>> SaveReadingProgress(int userId, ReadingProgressRequestDto dto, CancellationToken cancellationToken = default);
        Task<ServiceResult<ReadingAdjustResponseDto>> AdjustReadingLevel(int userId, ReadingAdjustRequestDto dto, CancellationToken cancellationToken = default);
    }
}
