using Backend.Models.DTOs;
using Backend.Repositories.IRepositories;
using Backend.Services.IServices;

namespace Backend.Services
{
    public class WordleService : IWordleService
    {
        private const int WordLengthFloor = 3;
        private const int WordLengthTop = 12;
        private readonly IWordleRepository _wordleRepository;

        public WordleService(IWordleRepository wordleRepository)
        {
            _wordleRepository = wordleRepository;
        }

        public async Task<ServiceResult<WordleDto>> NewGame(
            int userId,
            int wordLength,
            CancellationToken cancellationToken = default)
        {
            if (wordLength is < WordLengthFloor or > WordLengthTop)
            {
                return ServiceResult<WordleDto>.ValidationError(
                    $"Kelime uzunluğu {WordLengthFloor} ile {WordLengthTop} arasında olmalı.");
            }

            int wordCount = await _wordleRepository.CountPlayableWordsAsync(
                userId,
                wordLength,
                cancellationToken);

            if (wordCount == 0)
            {
                return ServiceResult<WordleDto>.ValidationError(
                    $"Takip ettiğin kelimeler arasında {wordLength} harfli bir Wordle kelimesi bulunamadı.");
            }

            int randomIndex = Random.Shared.Next(wordCount);
            WordleDto? randomWord = await _wordleRepository.GetPlayableWordAtIndexAsync(
                userId,
                wordLength,
                randomIndex,
                cancellationToken);

            if (randomWord == null)
            {
                return ServiceResult<WordleDto>.NotFound("Wordle kelimesi bulunamadi.");
            }

            return ServiceResult<WordleDto>.Ok(randomWord);
        }
    }
}
