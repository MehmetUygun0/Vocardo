using Backend.Models.DTOs;

namespace Backend.Services.IServices
{
    public interface IWordleService
    {
        Task<ServiceResult<WordleDto>> NewGame(int userId, int wordLength, CancellationToken cancellationToken = default);
    }
}
