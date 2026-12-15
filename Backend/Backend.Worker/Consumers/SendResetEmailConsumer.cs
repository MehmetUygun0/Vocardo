using Backend.Contracts;
using Backend.Utility;
using MassTransit;

namespace Backend.Worker.Consumers
{
    public class SendResetEmailConsumer : IConsumer<SendResetEmailCommand>
    {
        private readonly EmailService _emailService;
        private readonly ILogger<SendResetEmailConsumer> _logger;

        public SendResetEmailConsumer(
            EmailService emailService,
            ILogger<SendResetEmailConsumer> logger)
        {
            _emailService = emailService;
            _logger = logger;
        }

        public async Task Consume(ConsumeContext<SendResetEmailCommand> context)
        {
            SendResetEmailCommand message = context.Message;
            await _emailService.SendResetCodeAsync(message.Email, message.ResetCode);

            _logger.LogInformation(
                "Password reset email sent for CorrelationId {CorrelationId}.",
                message.CorrelationId);
        }
    }
}
