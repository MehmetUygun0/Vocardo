using Backend.Contracts;
using Backend.Hubs;
using MassTransit;
using Microsoft.AspNetCore.SignalR;

namespace Backend.Consumers
{
    public class StoryGenerationCompletedConsumer : IConsumer<StoryGenerationCompletedEvent>
    {
        private readonly IHubContext<NotificationHub> _hubContext;
        private readonly ILogger<StoryGenerationCompletedConsumer> _logger;

        public StoryGenerationCompletedConsumer(
            IHubContext<NotificationHub> hubContext,
            ILogger<StoryGenerationCompletedConsumer> logger)
        {
            _hubContext = hubContext;
            _logger = logger;
        }

        public async Task Consume(ConsumeContext<StoryGenerationCompletedEvent> context)
        {
            StoryGenerationCompletedEvent message = context.Message;

            await _hubContext.Clients
                .User(message.UserId.ToString())
                .SendAsync("StoryGenerationCompleted", new
                {
                    jobId = message.JobId,
                    succeeded = message.Succeeded,
                    story = message.Story,
                    errorMessage = message.ErrorMessage,
                    statusCode = message.StatusCode
                }, context.CancellationToken);

            _logger.LogInformation(
                "Dispatched StoryGenerationCompleted SignalR notification for JobId {JobId}, UserId {UserId}, Succeeded {Succeeded}.",
                message.JobId,
                message.UserId,
                message.Succeeded);
        }
    }
}
