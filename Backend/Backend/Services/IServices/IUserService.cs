using Backend.Models.DTOs;

namespace Backend.Services.IServices
{
    public interface IUserService
    {
        Task<ServiceResult> Register(RegisterDto dto, CancellationToken cancellationToken = default);
        Task<ServiceResult<AuthTokensDto>> Login(LoginDto dto, CancellationToken cancellationToken = default);
        Task<ServiceResult<GoogleLoginResponseDto>> LoginWithGoogle(GoogleLoginDto dto, CancellationToken cancellationToken = default);
        Task<ServiceResult<ForgotPasswordResponseDto>> ForgotPassword(string usernameOrEmail, CancellationToken cancellationToken = default);
        Task<ServiceResult<MessageResponseDto>> ResetPassword(ResetPasswordDto dto, CancellationToken cancellationToken = default);
        Task<ServiceResult<AuthTokensDto>> RefreshToken(RefreshTokenDto dto, CancellationToken cancellationToken = default);
        Task<ServiceResult<ProfileDto>> GetProfile(int userId, CancellationToken cancellationToken = default);
        Task<ServiceResult<UpdateDailyWordsResponseDto>> UpdateDailyWords(int userId, UpdateDailyWordsDto dto, CancellationToken cancellationToken = default);
        Task<ServiceResult<UpdateLevelResponseDto>> UpdateLevel(int userId, UpdatelevelDto dto, CancellationToken cancellationToken = default);
        Task<ServiceResult<UpdateThemeResponseDto>> UpdateTheme(int userId, UpdateThemeDto dto, CancellationToken cancellationToken = default);
        Task<ServiceResult<MessageResponseDto>> DeleteAccount(int userId, CancellationToken cancellationToken = default);
    }
}
