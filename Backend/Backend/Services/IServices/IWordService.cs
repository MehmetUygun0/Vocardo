using Backend.Models.DTOs;

namespace Backend.Services.IServices
{
    public interface IWordService
    {
        Task<ServiceResult<List<WordDto>>> DailyWord(int userId, bool forceNew = false, CancellationToken cancellationToken = default);
        Task<ServiceResult<QueuedOperationDto>> DailyWordResult(int userId, List<WordTestResultDto> dto, CancellationToken cancellationToken = default);
        Task<ServiceResult<LibraryWordsResponseDto>> GetLibraryWords(int userId, string level, CancellationToken cancellationToken = default);
    }
}
