using Backend.Contracts;
using Backend.Models;
using Backend.Repositories.IRepositories;
using Backend.Utility;
using MassTransit;

namespace Backend.Worker.Consumers
{
    public class GenerateStoryConsumer : IConsumer<GenerateStoryCommand>
    {
        private readonly AiStoryGenerator _aiStoryGenerator;
        private readonly IWordChainRepository _wordChainRepository;
        private readonly ILogger<GenerateStoryConsumer> _logger;

        public GenerateStoryConsumer(
            AiStoryGenerator aiStoryGenerator,
            IWordChainRepository wordChainRepository,
            ILogger<GenerateStoryConsumer> logger)
        {
            _aiStoryGenerator = aiStoryGenerator;
            _wordChainRepository = wordChainRepository;
            _logger = logger;
        }

        public async Task Consume(ConsumeContext<GenerateStoryCommand> context)
        {
            GenerateStoryCommand message = context.Message;

            try
            {
                string story = await _aiStoryGenerator.GenerateStoryAsync(
                    message.Words,
                    message.UserLevel,
                    context.CancellationToken);

                await _wordChainRepository.UpdateStoryJobAsync(
                    message.JobId,
                    StoryJobStatus.Completed,
                    story,
                    null,
                    200,
                    context.CancellationToken);

                await context.Publish(new StoryGenerationCompletedEvent(
                    message.JobId,
                    message.UserId,
                    true,
                    story,
                    null,
                    200), context.CancellationToken);
            }
            catch (AiProviderException ex)
            {
                _logger.LogWarning(ex, "AI provider rejected story generation for JobId {JobId}.", message.JobId);
                await MarkFailedAsync(context, message, ex.Message, ex.ClientStatusCode);
            }
            catch (InvalidOperationException ex)
            {
                _logger.LogError(ex, "AI configuration or response invalid for JobId {JobId}.", message.JobId);
                await MarkFailedAsync(context, message, ex.Message, 500);
            }
            catch (Exception ex) when (ex is not HttpRequestException and not TaskCanceledException)
            {
                _logger.LogError(ex, "Unexpected error during story generation for JobId {JobId}.", message.JobId);
                await MarkFailedAsync(context, message, "Hikâye oluşturulurken beklenmeyen bir hata oluştu.", 500);
            }
        }

        private async Task MarkFailedAsync(
            ConsumeContext<GenerateStoryCommand> context,
            GenerateStoryCommand message,
            string errorMessage,
            int statusCode)
        {
            await _wordChainRepository.UpdateStoryJobAsync(
                message.JobId,
                StoryJobStatus.Failed,
                null,
                errorMessage,
                statusCode,
                context.CancellationToken);

            await context.Publish(new StoryGenerationCompletedEvent(
                message.JobId,
                message.UserId,
                false,
                null,
                errorMessage,
                statusCode), context.CancellationToken);
        }
    }
}
