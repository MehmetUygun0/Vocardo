using System.ComponentModel.DataAnnotations;

namespace Backend.Models.DTOs
{
    public class ForgotPasswordDto
    {
        [MaxLength(254)]
        public string? Email { get; set; }

        [MaxLength(254)]
        public string? UserNameOrEmail { get; set; }
    }

    public class ForgotPasswordResponseDto
    {
        public required string Message { get; set; }
        public required int ExpiresInSeconds { get; set; }
    }

    public class ResetPasswordDto
    {
        [StringLength(254, MinimumLength = 1)]
        public required string UserNameOrEmail { get; set; }

        public required int Code { get; set; }

        [StringLength(128, MinimumLength = 8)]
        public required string NewPassword { get; set; }
    }

    public class LoginDto
    {
        [StringLength(80, MinimumLength = 1)]
        public required string UserName { get; set; }

        [StringLength(128, MinimumLength = 1)]
        public required string Password { get; set; }
    }

    public class GoogleLoginDto
    {
        [StringLength(16_384, MinimumLength = 1)]
        public required string IdToken { get; set; }
    }

    public class RegisterDto
    {
        [StringLength(80, MinimumLength = 3)]
        public required string UserName { get; set; }

        [StringLength(128, MinimumLength = 8)]
        public required string Password { get; set; }

        [EmailAddress]
        [MaxLength(254)]
        public required string Email { get; set; }
    }

    public class RefreshTokenDto
    {
        [StringLength(512, MinimumLength = 1)]
        public required string RefreshToken { get; set; }
    }

    public class ProfileLevelStatDto
    {
        public required string Level { get; set; }
        public required int Words { get; set; }
    }

    public class ProfileDto
    {
        public required string UserName { get; set; }
        public required DateTime CreatedAt { get; set; }
        public required string Level { get; set; }
        public required int TotalLearnedWords { get; set; }
        public required int DailyNewWords { get; set; }
        public required bool HasCompletedDailyStudyToday { get; set; }
        public required bool IsDarkMode { get; set; }
        public int CurrentLevelSkipCount { get; set; }
        public int FreeLevelWordLimit { get; set; }
        public bool IsDailyWordLimitReached { get; set; }
        public required List<ProfileLevelStatDto> LevelBasedLearnedWords { get; set; }
    }

    public class UpdateThemeDto
    {
        public required bool IsDarkMode { get; set; }
    }

    public class UpdateDailyWordsDto
    {
        [Range(5, 25)]
        public required int DailyNewWords { get; set; }
    }

    public class UpdatelevelDto
    {
        [StringLength(2, MinimumLength = 2)]
        public required string Level { get; set; }
    }
}
