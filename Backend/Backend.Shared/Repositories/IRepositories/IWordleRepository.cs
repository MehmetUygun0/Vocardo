using Backend.Models.DTOs;

namespace Backend.Repositories.IRepositories
{
    public interface IWordleRepository : IBaseRepository
    {
        Task<int> CountPlayableWordsAsync(int userId, int wordLength, CancellationToken cancellationToken = default);
        Task<WordleDto?> GetPlayableWordAtIndexAsync(int userId, int wordLength, int index, CancellationToken cancellationToken = default);
    }
}
