namespace Backend.Models.DTOs
{
    public sealed record AuthTokensDto(string AccessToken, string RefreshToken);

    public sealed record GoogleLoginResponseDto(
        string UserName,
        string AccessToken,
        string RefreshToken,
        bool AccountLinked,
        bool IsNewUser,
        string? Message);

    public sealed record MessageResponseDto(string Message);

    public sealed record UpdateDailyWordsResponseDto(int DailyNewWords);

    public sealed record UpdateLevelResponseDto(string Level, int DailyNewWords);

    public sealed record UpdateThemeResponseDto(bool IsDarkMode);

    public sealed record QueuedOperationDto(bool Queued, Guid CorrelationId);

    public sealed record WordChainJobCreatedDto(Guid JobId, string Status);

    public sealed record StoryJobStatusDto(
        Guid JobId,
        string Status,
        string? Story,
        string? ErrorMessage,
        int? StatusCode);
}
