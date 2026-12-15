using Backend.Models;
using Backend.Models.DTOs;

namespace Backend.Contracts
{
    public record SendResetEmailCommand(
        Guid CorrelationId,
        string Email,
        int ResetCode);

    public record GenerateStoryCommand(
        Guid JobId,
        int UserId,
        List<string> Words,
        string UserLevel);

    public record StoryGenerationCompletedEvent(
        Guid JobId,
        int UserId,
        bool Succeeded,
        string? Story,
        string? ErrorMessage,
        int? StatusCode);

    public record SaveDailyWordResultCommand(
        Guid CorrelationId,
        int UserId,
        List<WordTestResultDto> Results);

    public record SavePracticeActivityCommand(
        Guid CorrelationId,
        int UserId,
        PracticeActivityDto Activity);

    public record SaveReadingProgressCommand(
        Guid CorrelationId,
        int UserId,
        ReadingProgressRequestDto Progress);
}
