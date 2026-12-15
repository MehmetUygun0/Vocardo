using Backend.Models;
using Backend.Models.DTOs;

namespace Backend.Repositories.IRepositories
{
    public interface IWordRepository : IBaseRepository
    {
        Task<List<WordDto>> GetNewDailyWordAsync(int skip, int take, LevelStep levelStep, CancellationToken cancellationToken = default);
        Task<List<WordDto>> GetDueDailyWordsAsync(int userId, DateTime today, CancellationToken cancellationToken = default);
        Task<List<int>> GetExistingWordIdsAsync(List<int> wordIds, CancellationToken cancellationToken = default);
        Task<LibraryWordsResponseDto> GetLibraryWordsByLevelAsync(int userId, string level, int limit, CancellationToken cancellationToken = default);
    }
}
