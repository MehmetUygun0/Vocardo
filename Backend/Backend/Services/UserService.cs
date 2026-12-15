using Backend.Contracts;
using Backend.Models;
using Backend.Models.DTOs;
using Backend.Repositories.IRepositories;
using Backend.Services.IServices;
using Backend.Utility;
using Google.Apis.Auth;
using MassTransit;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using System.Net.Mail;
using System.Text;
using RandomNumberGenerator = System.Security.Cryptography.RandomNumberGenerator;

namespace Backend.Services
{
    public class UserService : IUserService
    {
        private const string GenericRegisterFailureMessage = "Kayıt sırasında beklenmeyen bir sorun oluştu. Lütfen tekrar deneyin.";
        private const string UserNameAlreadyExistsMessage = "Bu kullanıcı adı zaten kullanılıyor. Lütfen başka bir kullanıcı adı seçin.";
        private const string EmailAlreadyExistsMessage = "Bu e-posta adresiyle kayıtlı bir hesap zaten var.";
        private const string UserNameAndEmailAlreadyExistMessage = "Bu kullanıcı adı ve e-posta adresi zaten kullanılıyor.";
        private const string GenericLoginFailureMessage = "Kullanıcı adı veya şifre hatalı.";
        private const string GenericGoogleLoginFailureMessage = "Google ile giriş tamamlanamadı.";
        private const string GoogleAccountLinkedMessage = "Zaten hesabınız varmış bu hesapları birleştiriyorummm..";
        private const string GoogleValidationUnavailableMessage = "Google doğrulama servisine şu anda ulaşılamıyor. Lütfen tekrar deneyin.";
        private const string GenericResetStartedMessage = "Hesap uygunsa sıfırlama kodu e-posta adresine gönderildi.";
        private const string GenericResetCodeInvalidMessage = "Kod hatalı veya süresi dolmuş.";
        private const string ReusedHistoryMessage = "Yeni şifre son 3 şifrenizden farklı olmalıdır.";
        private const string GenericRefreshFailureMessage = "Oturum yenilenemedi. Lütfen tekrar giriş yapın.";
        private const int MaxPasswordResetAttempts = 5;
        private static readonly byte[] DummyPasswordHash = PasswordHasher.HashPassword(
            "Vocardo-Timing-Defense-Only-9!");
        private readonly IUserRepository _userRepository;
        private readonly JwtHelper _jwtHelper;
        private readonly IPublishEndpoint _publishEndpoint;
        private readonly IMemoryCache _memoryCache;
        private readonly JwtSettings _jwtSettings;
        private readonly PasswordResetSettings _passwordResetSettings;
        private readonly GoogleAuthenticationSettings _googleAuthenticationSettings;
        private readonly ILogger<UserService> _logger;

        public UserService(
            IUserRepository userRepository,
            IPublishEndpoint publishEndpoint,
            IMemoryCache memoryCache,
            JwtHelper jwtHelper,
            IOptions<JwtSettings> jwtOptions,
            IOptions<PasswordResetSettings> passwordResetOptions,
            IOptions<GoogleAuthenticationSettings> googleAuthenticationOptions,
            ILogger<UserService> logger)
        {
            _userRepository = userRepository;
            _publishEndpoint = publishEndpoint;
            _memoryCache = memoryCache;
            _jwtHelper = jwtHelper;
            _jwtSettings = jwtOptions.Value;
            _passwordResetSettings = passwordResetOptions.Value;
            _googleAuthenticationSettings = googleAuthenticationOptions.Value;
            _logger = logger;
        }

        public async Task<ServiceResult> Register(RegisterDto dto, CancellationToken cancellationToken = default)
        {
            string userName = dto.UserName?.Trim() ?? string.Empty;
            string email = dto.Email?.Trim().ToLowerInvariant() ?? string.Empty;

            if (string.IsNullOrWhiteSpace(userName) ||
                string.IsNullOrWhiteSpace(email) ||
                string.IsNullOrWhiteSpace(dto.Password))
            {
                return ServiceResult.ValidationError("Kullanıcı adı, e-posta ve şifre zorunludur.");
            }

            if (userName.Length < 3 || userName.Length > 80)
            {
                return ServiceResult.ValidationError("Kullanıcı adı 3 ile 80 karakter arasında olmalıdır.");
            }

            if (email.Length > 254 ||
                !MailAddress.TryCreate(email, out var parsedEmail) ||
                !string.Equals(parsedEmail.Address, email, StringComparison.OrdinalIgnoreCase))
            {
                return ServiceResult.ValidationError("Geçerli bir e-posta adresi girin.");
            }

            if (!PasswordPolicy.IsValid(dto.Password))
            {
                return ServiceResult.ValidationError(PasswordPolicy.RequirementsMessage);
            }

            User? userFromDb = await _userRepository.GetByEmailAsync(email, cancellationToken);
            User? userNameFromDb = await _userRepository.GetByUserNameAsync(userName, cancellationToken);

            if (userFromDb != null || userNameFromDb != null)
            {
                return CreateRegistrationConflictResult(
                    userNameFromDb != null,
                    userFromDb != null);
            }

            byte[] passwordHash = PasswordHasher.HashPassword(dto.Password);
            var newUser = new User
            {
                UserName = userName,
                Password = passwordHash,
                Email = email,
                CreatedAt = DateTime.UtcNow
            };
            var skipCountsOfUsers = new List<SkipCountsOfUsers>
            {
                new SkipCountsOfUsers {UserLevel=LevelStep.A1.ToString() },
                new SkipCountsOfUsers {UserLevel=LevelStep.A2.ToString() },
                new SkipCountsOfUsers {UserLevel=LevelStep.B1.ToString() },
                new SkipCountsOfUsers {UserLevel=LevelStep.B2.ToString() },
                new SkipCountsOfUsers {UserLevel=LevelStep.C1.ToString() }
            };


            try
            {
                await _userRepository.RegisterUserAsync(
                    newUser, skipCountsOfUsers,
                    new UserProgressSettings(),
                    new UserPasswordHistory
                    {
                        PasswordHash = passwordHash,
                        ChangedAtUtc = newUser.CreatedAt
                    },
                    cancellationToken);
            }
            catch (DbUpdateException ex)
            {
                User? conflictingUserName = await _userRepository.GetByUserNameAsync(userName, cancellationToken);
                User? conflictingEmail = await _userRepository.GetByEmailAsync(email, cancellationToken);

                if (conflictingUserName != null || conflictingEmail != null)
                {
                    return CreateRegistrationConflictResult(
                        conflictingUserName != null,
                        conflictingEmail != null);
                }

                _logger.LogError(ex, "User registration failed while saving database changes.");
                return ServiceResult.Error(GenericRegisterFailureMessage);
            }

            return ServiceResult.Ok();
        }

        public async Task<ServiceResult<AuthTokensDto>> Login(
            LoginDto dto,
            CancellationToken cancellationToken = default)
        {
            string userName = dto.UserName?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(userName) || string.IsNullOrWhiteSpace(dto.Password))
            {
                return ServiceResult<AuthTokensDto>.Unauthorized(GenericLoginFailureMessage);
            }

            var user = await _userRepository.GetByUserNameAsync(userName, cancellationToken);

            if (user is null)
            {
                _ = PasswordHasher.VerifyPassword(dto.Password, DummyPasswordHash);
                return ServiceResult<AuthTokensDto>.Unauthorized(GenericLoginFailureMessage);
            }

            var passwordVerificationResult = PasswordHasher.VerifyPassword(dto.Password, user.Password);
            if (passwordVerificationResult == PasswordHashVerificationResult.Failed)
            {
                return ServiceResult<AuthTokensDto>.Unauthorized(GenericLoginFailureMessage);
            }

            if (passwordVerificationResult == PasswordHashVerificationResult.SuccessRehashNeeded)
            {
                user.Password = PasswordHasher.HashPassword(dto.Password);
            }

            var accessToken = _jwtHelper.GenerateToken(user.UserName, user.Id.ToString());
            var refreshToken = JwtHelper.GenerateRefreshToken();

            user.RefreshToken = RefreshTokenHasher.Hash(refreshToken);
            user.RefreshTokenExpiryTime = DateTime.UtcNow.AddDays(_jwtSettings.RefreshTokenDays);
            await _userRepository.SaveChangesAsync(cancellationToken);

            return ServiceResult<AuthTokensDto>.Ok(new AuthTokensDto(accessToken, refreshToken));
        }

        public async Task<ServiceResult<GoogleLoginResponseDto>> LoginWithGoogle(
            GoogleLoginDto dto,
            CancellationToken cancellationToken = default)
        {
            var trustedClientIds = _googleAuthenticationSettings.ClientIds
                .Where(clientId => !string.IsNullOrWhiteSpace(clientId))
                .Select(clientId => clientId.Trim())
                .Distinct(StringComparer.Ordinal)
                .ToArray();

            if (trustedClientIds.Length == 0)
            {
                _logger.LogError("Google authentication has no configured OAuth client ID.");
                return ServiceResult<GoogleLoginResponseDto>.ServiceUnavailable(
                    "Google ile giriş henüz yapılandırılmadı.");
            }

            if (string.IsNullOrWhiteSpace(dto?.IdToken))
            {
                return ServiceResult<GoogleLoginResponseDto>.Unauthorized(GenericGoogleLoginFailureMessage);
            }

            GoogleJsonWebSignature.Payload payload;
            try
            {
                payload = await GoogleJsonWebSignature.ValidateAsync(
                    dto.IdToken,
                    new GoogleJsonWebSignature.ValidationSettings
                    {
                        Audience = trustedClientIds
                    });
            }
            catch (InvalidJwtException ex)
            {
                _logger.LogWarning(ex, "Google ID token validation failed.");
                return ServiceResult<GoogleLoginResponseDto>.Unauthorized(GenericGoogleLoginFailureMessage);
            }
            catch (ArgumentException ex)
            {
                _logger.LogWarning(ex, "Google ID token format is invalid.");
                return ServiceResult<GoogleLoginResponseDto>.Unauthorized(GenericGoogleLoginFailureMessage);
            }
            catch (HttpRequestException ex)
            {
                _logger.LogWarning(ex, "Google token verification request failed.");
                return ServiceResult<GoogleLoginResponseDto>.ServiceUnavailable(GoogleValidationUnavailableMessage);
            }
            catch (TaskCanceledException ex) when (!cancellationToken.IsCancellationRequested)
            {
                _logger.LogWarning(ex, "Google token verification timed out.");
                return ServiceResult<GoogleLoginResponseDto>.ServiceUnavailable(GoogleValidationUnavailableMessage);
            }

            string googleSubject = payload.Subject?.Trim() ?? string.Empty;
            string email = payload.Email?.Trim().ToLowerInvariant() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(googleSubject) ||
                string.IsNullOrWhiteSpace(email) ||
                !payload.EmailVerified)
            {
                return ServiceResult<GoogleLoginResponseDto>.Unauthorized(GenericGoogleLoginFailureMessage);
            }

            bool accountLinked = false;
            bool isNewUser = false;
            var user = await _userRepository.GetByGoogleSubjectAsync(googleSubject, cancellationToken);
            if (user == null)
            {
                user = await _userRepository.GetByEmailAsync(email, cancellationToken);

                if (user != null)
                {
                    if (!string.IsNullOrWhiteSpace(user.GoogleSubject) &&
                        !string.Equals(user.GoogleSubject, googleSubject, StringComparison.Ordinal))
                    {
                        return ServiceResult<GoogleLoginResponseDto>.Conflict(GenericGoogleLoginFailureMessage);
                    }

                    user.GoogleSubject = googleSubject;
                    accountLinked = true;
                }
                else
                {
                    user = new User
                    {
                        UserName = await CreateAvailableUserNameAsync(payload.Name, payload.GivenName, email, cancellationToken),
                        Email = email,
                        GoogleSubject = googleSubject,
                        Password = PasswordHasher.HashPassword(Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))),
                        CreatedAt = DateTime.UtcNow
                    };
                    var skipCountsOfUsers = new List<SkipCountsOfUsers>
                    {
                        new SkipCountsOfUsers { UserLevel = LevelStep.A1.ToString() },
                        new SkipCountsOfUsers { UserLevel = LevelStep.A2.ToString() },
                        new SkipCountsOfUsers { UserLevel = LevelStep.B1.ToString() },
                        new SkipCountsOfUsers { UserLevel = LevelStep.B2.ToString() },
                        new SkipCountsOfUsers { UserLevel = LevelStep.C1.ToString() }
                    };

                    try
                    {
                        await _userRepository.RegisterUserAsync(
                            user,
                            skipCountsOfUsers,
                            new UserProgressSettings(),
                            passwordHistory: null,
                            cancellationToken);
                        isNewUser = true;
                    }
                    catch (DbUpdateException ex)
                    {
                        var existingGoogleUser = await _userRepository.GetByGoogleSubjectAsync(googleSubject, cancellationToken);
                        if (existingGoogleUser != null)
                        {
                            user = existingGoogleUser;
                        }
                        else
                        {
                            _logger.LogWarning(ex, "Google user creation failed due to a database conflict.");
                            return ServiceResult<GoogleLoginResponseDto>.Conflict(GenericGoogleLoginFailureMessage);
                        }
                    }
                }
            }

            var accessToken = _jwtHelper.GenerateToken(user.UserName, user.Id.ToString());
            var refreshToken = JwtHelper.GenerateRefreshToken();

            user.RefreshToken = RefreshTokenHasher.Hash(refreshToken);
            user.RefreshTokenExpiryTime = DateTime.UtcNow.AddDays(_jwtSettings.RefreshTokenDays);
            await _userRepository.SaveChangesAsync(cancellationToken);

            return ServiceResult<GoogleLoginResponseDto>.Ok(new GoogleLoginResponseDto(
                user.UserName,
                accessToken,
                refreshToken,
                accountLinked,
                isNewUser,
                accountLinked ? GoogleAccountLinkedMessage : null));
        }

        public async Task<ServiceResult<ForgotPasswordResponseDto>> ForgotPassword(
            string usernameOrEmail,
            CancellationToken cancellationToken = default)
        {
            User? user = await GetByUserNameOrEmailAsync(usernameOrEmail, cancellationToken);

            if (user is null || await IsGoogleOnlyAccountAsync(user, cancellationToken))
            {
                return CreatePasswordResetStartedResult();
            }

            int resetCode = RandomNumberGenerator.GetInt32(
                _passwordResetSettings.CodeMinValue,
                _passwordResetSettings.CodeMaxValue);

            _memoryCache.Set(
                GetResetCodeCacheKey(user.Email),
                new PasswordResetCodeEntry(resetCode),
                TimeSpan.FromMinutes(_passwordResetSettings.CodeLifetimeMinutes));

            await _publishEndpoint.Publish(new SendResetEmailCommand(
                Guid.NewGuid(),
                user.Email,
                resetCode), cancellationToken);

            return CreatePasswordResetStartedResult();
        }

        public async Task<ServiceResult<MessageResponseDto>> ResetPassword(
            ResetPasswordDto dto,
            CancellationToken cancellationToken = default)
        {
            if (!PasswordPolicy.IsValid(dto.NewPassword))
            {
                return ServiceResult<MessageResponseDto>.ValidationError(PasswordPolicy.RequirementsMessage);
            }

            User? user = await GetByUserNameOrEmailAsync(dto.UserNameOrEmail, cancellationToken);

            if (user == null || await IsGoogleOnlyAccountAsync(user, cancellationToken))
            {
                return ServiceResult<MessageResponseDto>.ValidationError(GenericResetCodeInvalidMessage);
            }

            string cacheKey = GetResetCodeCacheKey(user.Email);
            bool hasResetCode = _memoryCache.TryGetValue(
                cacheKey,
                out PasswordResetCodeEntry? resetCodeEntry);
            bool attemptsExhausted = false;

            if (!hasResetCode ||
                resetCodeEntry == null ||
                !resetCodeEntry.Validate(dto.Code, out attemptsExhausted))
            {
                if (attemptsExhausted)
                {
                    _memoryCache.Remove(cacheKey);
                }

                return ServiceResult<MessageResponseDto>.ValidationError(GenericResetCodeInvalidMessage);
            }

            var passwordHistory = await _userRepository.GetPasswordHistoryAsync(user.Id, cancellationToken);
            bool matchesCurrentPassword = PasswordHasher.VerifyPassword(dto.NewPassword, user.Password) !=
                                          PasswordHashVerificationResult.Failed;
            bool matchesRecentPassword = passwordHistory
                .Take(3)
                .Any(history => PasswordHasher.VerifyPassword(dto.NewPassword, history.PasswordHash) !=
                                PasswordHashVerificationResult.Failed);

            if (matchesCurrentPassword || matchesRecentPassword)
            {
                return ServiceResult<MessageResponseDto>.ValidationError(ReusedHistoryMessage);
            }

            if (!resetCodeEntry.TryConsume(dto.Code))
            {
                return ServiceResult<MessageResponseDto>.ValidationError(GenericResetCodeInvalidMessage);
            }

            _memoryCache.Remove(cacheKey);

            byte[] newPasswordHash = PasswordHasher.HashPassword(dto.NewPassword);
            user.Password = newPasswordHash;
            user.RefreshToken = null;
            user.RefreshTokenExpiryTime = null;

            await _userRepository.AddPasswordHistoryAsync(new UserPasswordHistory
            {
                UserId = user.Id,
                PasswordHash = newPasswordHash,
                ChangedAtUtc = DateTime.UtcNow
            }, cancellationToken);

            _userRepository.RemovePasswordHistories(passwordHistory.Skip(2));
            await _userRepository.SaveChangesAsync(cancellationToken);

            return ServiceResult<MessageResponseDto>.Ok(new MessageResponseDto("Şifre başarıyla sıfırlandı."));
        }

        public async Task<ServiceResult<AuthTokensDto>> RefreshToken(
            RefreshTokenDto dto,
            CancellationToken cancellationToken = default)
        {
            if (dto == null || string.IsNullOrWhiteSpace(dto.RefreshToken))
            {
                return ServiceResult<AuthTokensDto>.ValidationError(GenericRefreshFailureMessage);
            }

            var refreshTokenHash = RefreshTokenHasher.Hash(dto.RefreshToken);
            var user = await _userRepository.GetByRefreshTokenHashAsync(refreshTokenHash, cancellationToken);

            if (user == null || user.RefreshTokenExpiryTime < DateTime.UtcNow)
            {
                return ServiceResult<AuthTokensDto>.Unauthorized(GenericRefreshFailureMessage);
            }

            var newAccessToken = _jwtHelper.GenerateToken(user.UserName, user.Id.ToString());
            var newRefreshToken = JwtHelper.GenerateRefreshToken();
            string newRefreshTokenHash = RefreshTokenHasher.Hash(newRefreshToken);
            DateTime newExpiryTime = DateTime.UtcNow.AddDays(_jwtSettings.RefreshTokenDays);

            bool rotated = await _userRepository.RotateRefreshTokenAsync(
                user.Id,
                refreshTokenHash,
                newRefreshTokenHash,
                newExpiryTime,
                DateTime.UtcNow,
                cancellationToken);

            if (!rotated)
            {
                return ServiceResult<AuthTokensDto>.Unauthorized(GenericRefreshFailureMessage);
            }

            return ServiceResult<AuthTokensDto>.Ok(new AuthTokensDto(newAccessToken, newRefreshToken));
        }

        public async Task<ServiceResult<ProfileDto>> GetProfile(
            int userId,
            CancellationToken cancellationToken = default)
        {
            var user = await _userRepository.GetUserByIdAsync(userId, cancellationToken: cancellationToken);
            if (user == null)
            {
                return ServiceResult<ProfileDto>.NotFound("Kullanıcı bulunamadı.");
            }

            var progressSettings = await _userRepository.GetProgressSettingsAsync(
                userId,
                cancellationToken: cancellationToken);
            var learnedWordProgresses = await _userRepository.GetLearnedWordProgressesWithWordsAsync(
                userId,
                cancellationToken);

            var levelStats = learnedWordProgresses
                .Where(progress => progress.Word != null && !string.IsNullOrWhiteSpace(progress.Word.Level))
                .GroupBy(progress => progress.Word!.Level)
                .OrderBy(group => group.Key)
                .Select(group => new ProfileLevelStatDto
                {
                    Level = group.Key,
                    Words = group.Count()
                })
                .ToList();

            int currentLevelSkipCount = progressSettings.SkipCountsOfUsers
                .FirstOrDefault(skip => skip.UserLevel == progressSettings.UserLevel)
                ?.SkipCount ?? 0;

            var profile = new ProfileDto
            {
                UserName = user.UserName,
                CreatedAt = user.CreatedAt,
                Level = progressSettings.UserLevel,
                TotalLearnedWords = Math.Max(progressSettings.TotalWordsLearned, learnedWordProgresses.Count),
                DailyNewWords = progressSettings.NumberOfNewWords,
                HasCompletedDailyStudyToday = progressSettings.LastDailyWord.Date == DateTime.UtcNow.Date,
                IsDarkMode = progressSettings.IsDarkMode,
                CurrentLevelSkipCount = currentLevelSkipCount,
                FreeLevelWordLimit = 80,
                IsDailyWordLimitReached = currentLevelSkipCount >= 80,
                LevelBasedLearnedWords = levelStats
            };

            return ServiceResult<ProfileDto>.Ok(profile);
        }

        public async Task<ServiceResult<UpdateDailyWordsResponseDto>> UpdateDailyWords(
            int userId,
            UpdateDailyWordsDto dto,
            CancellationToken cancellationToken = default)
        {
            if (dto.DailyNewWords < 5 || dto.DailyNewWords > 25)
            {
                return ServiceResult<UpdateDailyWordsResponseDto>.ValidationError(
                    "Günlük yeni kelime sayısı 5 ile 25 arasında olmalıdır.");
            }

            var progressSettings = await _userRepository.GetProgressSettingsAsync(
                userId,
                cancellationToken: cancellationToken);
            progressSettings.NumberOfNewWords = dto.DailyNewWords;
            await _userRepository.SaveChangesAsync(cancellationToken);

            return ServiceResult<UpdateDailyWordsResponseDto>.Ok(
                new UpdateDailyWordsResponseDto(progressSettings.NumberOfNewWords));
        }

        public async Task<ServiceResult<UpdateLevelResponseDto>> UpdateLevel(
            int userId,
            UpdatelevelDto dto,
            CancellationToken cancellationToken = default)
        {
            if (!Enum.TryParse<LevelStep>(dto.Level, ignoreCase: true, out var parsedLevel))
            {
                return ServiceResult<UpdateLevelResponseDto>.ValidationError("Geçersiz seviye.");
            }

            var progressSettings = await _userRepository.GetProgressSettingsAsync(
                userId,
                cancellationToken: cancellationToken);
            progressSettings.UserLevel = parsedLevel.ToString();
            progressSettings.ReadingSkipCount = ReadingLevelRanges.EnsureSkipCountInRange(
                parsedLevel,
                progressSettings.ReadingSkipCount);
            await _userRepository.SaveChangesAsync(cancellationToken);

            return ServiceResult<UpdateLevelResponseDto>.Ok(
                new UpdateLevelResponseDto(progressSettings.UserLevel, progressSettings.NumberOfNewWords));
        }

        public async Task<ServiceResult<UpdateThemeResponseDto>> UpdateTheme(
            int userId,
            UpdateThemeDto dto,
            CancellationToken cancellationToken = default)
        {
            var progressSettings = await _userRepository.GetProgressSettingsAsync(
                userId,
                cancellationToken: cancellationToken);
            progressSettings.IsDarkMode = dto.IsDarkMode;
            await _userRepository.SaveChangesAsync(cancellationToken);

            return ServiceResult<UpdateThemeResponseDto>.Ok(
                new UpdateThemeResponseDto(progressSettings.IsDarkMode));
        }

        public async Task<ServiceResult<MessageResponseDto>> DeleteAccount(
            int userId,
            CancellationToken cancellationToken = default)
        {
            bool deleted = await _userRepository.DeleteAccountAsync(userId, cancellationToken);
            if (!deleted)
            {
                return ServiceResult<MessageResponseDto>.NotFound("Kullanıcı bulunamadı.");
            }

            return ServiceResult<MessageResponseDto>.Ok(
                new MessageResponseDto("Hesap ve kullanıcı verileri silindi."));
        }

        private async Task<bool> IsGoogleOnlyAccountAsync(User user, CancellationToken cancellationToken)
        {
            if (string.IsNullOrWhiteSpace(user.GoogleSubject))
            {
                return false;
            }

            return !await _userRepository.HasPasswordHistoryAsync(user.Id, cancellationToken);
        }

        private async Task<User?> GetByUserNameOrEmailAsync(
            string usernameOrEmail,
            CancellationToken cancellationToken)
        {
            string identifier = usernameOrEmail?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(identifier))
            {
                return null;
            }

            try
            {
                _ = new MailAddress(identifier);
                return await _userRepository.GetByEmailAsync(identifier.ToLowerInvariant(), cancellationToken);
            }
            catch
            {
                return await _userRepository.GetByUserNameAsync(identifier, cancellationToken);
            }
        }

        private async Task<string> CreateAvailableUserNameAsync(
            string? fullName,
            string? givenName,
            string email,
            CancellationToken cancellationToken)
        {
            string? preferredSource = null;
            if (!string.IsNullOrWhiteSpace(fullName))
            {
                preferredSource = fullName;
            }
            else if (!string.IsNullOrWhiteSpace(givenName))
            {
                preferredSource = givenName;
            }

            string baseUserName = SanitizeUserName(preferredSource);
            if (string.IsNullOrWhiteSpace(baseUserName))
            {
                baseUserName = SanitizeUserName(email.Split('@', 2)[0]);
            }

            if (string.IsNullOrWhiteSpace(baseUserName))
            {
                baseUserName = "google_user";
            }
            else if (baseUserName.Length < 3)
            {
                baseUserName = $"{baseUserName}_user";
            }

            baseUserName = baseUserName[..Math.Min(baseUserName.Length, 68)];
            string candidate = baseUserName;
            int suffix = 1;

            while (await _userRepository.GetByUserNameAsync(candidate, cancellationToken) != null)
            {
                candidate = $"{baseUserName}_{suffix++}";
            }

            return candidate;
        }

        private static string SanitizeUserName(string? source)
        {
            if (string.IsNullOrWhiteSpace(source))
            {
                return string.Empty;
            }

            var builder = new StringBuilder(source.Length);
            bool lastWasSpace = false;

            foreach (char character in source.Trim())
            {
                if (char.IsWhiteSpace(character))
                {
                    if (!lastWasSpace && builder.Length > 0)
                    {
                        builder.Append(' ');
                        lastWasSpace = true;
                    }
                    continue;
                }

                if (char.IsLetterOrDigit(character) || character == '_' || character == '.' || character == '-')
                {
                    builder.Append(character);
                    lastWasSpace = false;
                }
            }

            return builder.ToString().Trim(' ', '.', '_', '-');
        }

        private static string GetResetCodeCacheKey(string email)
        {
            return $"password-reset:{email.Trim().ToLowerInvariant()}";
        }

        private static ServiceResult CreateRegistrationConflictResult(
            bool userNameExists,
            bool emailExists)
        {
            string message;
            if (userNameExists && emailExists)
            {
                message = UserNameAndEmailAlreadyExistMessage;
            }
            else if (userNameExists)
            {
                message = UserNameAlreadyExistsMessage;
            }
            else
            {
                message = EmailAlreadyExistsMessage;
            }

            return ServiceResult.Conflict(message);
        }

        private ServiceResult<ForgotPasswordResponseDto> CreatePasswordResetStartedResult()
        {
            return ServiceResult<ForgotPasswordResponseDto>.Ok(new ForgotPasswordResponseDto
            {
                Message = GenericResetStartedMessage,
                ExpiresInSeconds = _passwordResetSettings.CodeLifetimeMinutes * 60
            });
        }

        private sealed class PasswordResetCodeEntry
        {
            private readonly Lock _sync = new();
            private readonly int _code;
            private int _failedAttempts;
            private bool _isConsumed;

            public PasswordResetCodeEntry(int code)
            {
                _code = code;
            }

            public bool Validate(int candidate, out bool attemptsExhausted)
            {
                lock (_sync)
                {
                    if (_isConsumed || _failedAttempts >= MaxPasswordResetAttempts)
                    {
                        attemptsExhausted = true;
                        return false;
                    }

                    if (candidate == _code)
                    {
                        attemptsExhausted = false;
                        return true;
                    }

                    _failedAttempts += 1;
                    attemptsExhausted = _failedAttempts >= MaxPasswordResetAttempts;
                    return false;
                }
            }

            public bool TryConsume(int candidate)
            {
                lock (_sync)
                {
                    if (_isConsumed || candidate != _code)
                    {
                        return false;
                    }

                    _isConsumed = true;
                    return true;
                }
            }
        }
    }
}
