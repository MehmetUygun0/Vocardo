using Backend.Models.DTOs;
using Backend.Services.IServices;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.RateLimiting;
using Backend.Utility;

namespace Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [ResponseCache(Location = ResponseCacheLocation.None, NoStore = true)]
    public class UserController : BaseController
    {
        private readonly IUserService _userService;

        public UserController(IUserService userService)
        {
            _userService = userService;
        }

        [HttpPost("register")]
        [EnableRateLimiting(RateLimitPolicies.SensitiveAuthentication)]
        public async Task<IActionResult> Register([FromBody] RegisterDto dto, CancellationToken cancellationToken)
        {
            return ToActionResult(await _userService.Register(dto, cancellationToken));
        }

        [HttpPost("login")]
        [EnableRateLimiting(RateLimitPolicies.Login)]
        public async Task<IActionResult> Login([FromBody] LoginDto dto, CancellationToken cancellationToken)
        {
            return ToActionResult(await _userService.Login(dto, cancellationToken));
        }

        [HttpPost("google-login")]
        [EnableRateLimiting(RateLimitPolicies.Login)]
        public async Task<IActionResult> LoginWithGoogle([FromBody] GoogleLoginDto dto, CancellationToken cancellationToken)
        {
            return ToActionResult(await _userService.LoginWithGoogle(dto, cancellationToken));
        }

        [HttpPost("forgot-password")]
        [EnableRateLimiting(RateLimitPolicies.SensitiveAuthentication)]
        public async Task<IActionResult> ForgotPassword(
            [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] ForgotPasswordDto? dto,
            [FromQuery] string? usernameOrEmail,
            CancellationToken cancellationToken)
        {
            string identifier = dto?.UserNameOrEmail ?? dto?.Email ?? usernameOrEmail ?? string.Empty;

            return ToActionResult(await _userService.ForgotPassword(identifier, cancellationToken));
        }

        [HttpPost("reset-password")]
        [EnableRateLimiting(RateLimitPolicies.SensitiveAuthentication)]
        public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordDto dto, CancellationToken cancellationToken)
        {
            return ToActionResult(await _userService.ResetPassword(dto, cancellationToken));
        }

        [HttpPost("refresh")]
        [EnableRateLimiting(RateLimitPolicies.RefreshToken)]
        public async Task<IActionResult> RefreshToken([FromBody] RefreshTokenDto dto, CancellationToken cancellationToken)
        {
            return ToActionResult(await _userService.RefreshToken(dto, cancellationToken));
        }

        [Authorize]
        [HttpGet("profile")]
        public Task<IActionResult> GetProfile(CancellationToken cancellationToken)
        {
            return ExecuteAuthorizedAsync(userId => _userService.GetProfile(userId, cancellationToken));
        }

        [Authorize]
        [HttpPut("profile/daily-words")]
        public Task<IActionResult> UpdateDailyWords([FromBody] UpdateDailyWordsDto dto, CancellationToken cancellationToken)
        {
            return ExecuteAuthorizedAsync(userId => _userService.UpdateDailyWords(userId, dto, cancellationToken));
        }

        [Authorize]
        [HttpPut("profile/users-level-update")]
        public Task<IActionResult> UpdateLevel([FromBody] UpdatelevelDto dto, CancellationToken cancellationToken)
        {
            return ExecuteAuthorizedAsync(userId => _userService.UpdateLevel(userId, dto, cancellationToken));
        }

        [Authorize]
        [HttpPut("profile/theme")]
        public Task<IActionResult> UpdateTheme([FromBody] UpdateThemeDto dto, CancellationToken cancellationToken)
        {
            return ExecuteAuthorizedAsync(userId => _userService.UpdateTheme(userId, dto, cancellationToken));
        }

        [Authorize]
        [HttpDelete("account")]
        public Task<IActionResult> DeleteAccount(CancellationToken cancellationToken)
        {
            return ExecuteAuthorizedAsync(userId => _userService.DeleteAccount(userId, cancellationToken));
        }
    }
}
