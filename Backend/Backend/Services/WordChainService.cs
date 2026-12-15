using Backend.Contracts;
using Backend.Models;
using Backend.Models.DTOs;
using Backend.Repositories.IRepositories;
using Backend.Services.IServices;
using Backend.Utility;
using MassTransit;
using Microsoft.Extensions.Options;

namespace Backend.Services
{
    public class WordChainService : IWordChainService
    {
        private readonly IWordChainRepository _wordChainRepository;
        private readonly IPublishEndpoint _publishEndpoint;
        private readonly AiSettings _aiSettings;
        private readonly ILogger<WordChainService> _logger;

        public WordChainService(
            IWordChainRepository wordChainRepository,
            IPublishEndpoint publishEndpoint,
            IOptions<AiSettings> aiOptions,
            ILogger<WordChainService> logger)
        {
            _wordChainRepository = wordChainRepository;
            _publishEndpoint = publishEndpoint;
            _aiSettings = aiOptions.Value;
            _logger = logger;
        }

        public async Task<ServiceResult<WordChainJobCreatedDto>> GetWordChain(
            int userId,
            CancellationToken cancellationToken = default)
        {
            try
            {
                UserProgressSettings userProgressSettings = await _wordChainRepository.GetProgressSettingsAsync(
                    userId,
                    cancellationToken: cancellationToken);
                List<string> candidateWords = await _wordChainRepository.GetCandidateWordsAsync(
                    userId,
                    cancellationToken);
                int requiredWordCount = _aiSettings.StoryWordCount;

                if (requiredWordCount <= 0)
                {
                    throw new InvalidOperationException("Hikâye Oluştur kelime sayısı ayarı geçersiz.");
                }

                if (candidateWords.Count < requiredWordCount)
                {
                    return ServiceResult<WordChainJobCreatedDto>.ValidationError(
                        $"Hikâye oluşturmak için önce en az {requiredWordCount} kelime görmüş olman gerekiyor.");
                }

                HashSet<string> selectedWords = new();
                while (selectedWords.Count < requiredWordCount)
                {
                    int randomIndex = Random.Shared.Next(candidateWords.Count);
                    selectedWords.Add(candidateWords[randomIndex]);
                }

                Guid jobId = Guid.NewGuid();
                await _wordChainRepository.CreateStoryJobAsync(new StoryJob
                {
                    Id = jobId,
                    UserId = userId,
                    Status = StoryJobStatus.Pending,
                    CreatedAtUtc = DateTime.UtcNow
                }, cancellationToken);

                await _publishEndpoint.Publish(new GenerateStoryCommand(
                    jobId,
                    userId,
                    selectedWords.ToList(),
                    userProgressSettings.UserLevel), cancellationToken);

                return ServiceResult<WordChainJobCreatedDto>.Accepted(
                    new WordChainJobCreatedDto(jobId, StoryJobStatus.Pending.ToString()));
            }
            catch (OperationCanceledException)
            {
                throw;
            }
            catch (InvalidOperationException ex)
            {
                _logger.LogError(ex, "Story generation configuration is invalid.");
                return ServiceResult<WordChainJobCreatedDto>.Error(ex.Message);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Unexpected error while queuing story generation.");
                return ServiceResult<WordChainJobCreatedDto>.Error(
                    "Hikâye oluşturulurken beklenmeyen bir hata oluştu.");
            }
        }

        public async Task<ServiceResult<StoryJobStatusDto>> GetStoryJob(
            int userId,
            Guid jobId,
            CancellationToken cancellationToken = default)
        {
            StoryJob? job = await _wordChainRepository.GetStoryJobAsync(jobId, userId, cancellationToken);
            if (job is null)
            {
                return ServiceResult<StoryJobStatusDto>.NotFound("Hikâye işi bulunamadı.");
            }

            return ServiceResult<StoryJobStatusDto>.Ok(new StoryJobStatusDto(
                job.Id,
                job.Status.ToString(),
                job.Story,
                job.ErrorMessage,
                job.StatusCode));
        }
    }
}
