using Backend.Contracts;
using Backend.Models;
using Backend.Repositories.IRepositories;
using MassTransit;

namespace Backend.Worker.Consumers
{
    public class SavePracticeActivityConsumer : IConsumer<SavePracticeActivityCommand>
    {
        private readonly IUserProgressRepository _userProgressRepository;
        private readonly ILogger<SavePracticeActivityConsumer> _logger;

        public SavePracticeActivityConsumer(
            IUserProgressRepository userProgressRepository,
            ILogger<SavePracticeActivityConsumer> logger)
        {
            _userProgressRepository = userProgressRepository;
            _logger = logger;
        }

        public async Task Consume(ConsumeContext<SavePracticeActivityCommand> context)
        {
            CancellationToken cancellationToken = context.CancellationToken;
            SavePracticeActivityCommand message = context.Message;
            int userId = message.UserId;

            var user = await _userProgressRepository.GetUserByIdAsync(userId, cancellationToken: cancellationToken);
            if (user == null)
            {
                _logger.LogWarning(
                    "SavePracticeActivityConsumer could not find UserId {UserId}, CorrelationId {CorrelationId}.",
                    userId,
                    message.CorrelationId);
                return;
            }

            DateTime today = DateTime.UtcNow.Date;
            var dailyActivity = await _userProgressRepository.GetDailyActivityAsync(userId, today, cancellationToken);
            if (dailyActivity == null)
            {
                DateTime? previousActivityDate = await _userProgressRepository.GetLatestActivityDateAsync(userId, cancellationToken);
                user.CurrentStreakDays = previousActivityDate == today.AddDays(-1)
                    ? Math.Max(0, user.CurrentStreakDays) + 1
                    : 1;

                dailyActivity = new UserDailyActivity
                {
                    UserId = userId,
                    ActivityDate = today
                };
                await _userProgressRepository.AddDailyActivityAsync(dailyActivity, cancellationToken);
            }

            dailyActivity.AttemptCount += message.Activity.AttemptCount;
            dailyActivity.CorrectRecallCount += message.Activity.CorrectCount;

            await _userProgressRepository.SaveChangesAsync(cancellationToken);
        }
    }
}
