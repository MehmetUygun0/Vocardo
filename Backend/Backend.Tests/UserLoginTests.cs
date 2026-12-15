using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Backend.Models;
using Backend.Models.DTOs;
using Backend.Repositories.IRepositories;
using Backend.Services;
using Backend.Utility;
using MassTransit;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Moq;

namespace Backend.Tests;

public class UserLoginTests
{
    private static readonly JwtSettings TestJwtSettings = new()
    {
        SecretKey = "vocardo-unit-test-super-secret-jwt-key-32bytes!",
        Issuer = "VocardoTestIssuer",
        Audience = "VocardoTestAudience",
        AccessTokenMinutes = 30,
        RefreshTokenDays = 7
    };

    private static UserService CreateUserService(Mock<IUserRepository> userRepositoryMock)
    {
        var publishEndpointMock = new Mock<IPublishEndpoint>();
        var memoryCache = new MemoryCache(new MemoryCacheOptions());
        var jwtOptions = Options.Create(TestJwtSettings);
        var jwtHelper = new JwtHelper(jwtOptions);
        var passwordResetOptions = Options.Create(new PasswordResetSettings());
        var googleAuthOptions = Options.Create(new GoogleAuthenticationSettings());

        return new UserService(
            userRepositoryMock.Object,
            publishEndpointMock.Object,
            memoryCache,
            jwtHelper,
            jwtOptions,
            passwordResetOptions,
            googleAuthOptions,
            NullLogger<UserService>.Instance);
    }

    [Fact]
    public async Task Login_WithValidCredentials_ReturnsTokensAndStoresHashedRefreshToken()
    {
        const string rawPassword = "Vocardo#Login1";
        var user = new User
        {
            Id = 42,
            UserName = "mehmet",
            Email = "mehmet@example.com",
            Password = PasswordHasher.HashPassword(rawPassword)
        };

        var repoMock = new Mock<IUserRepository>();
        repoMock.Setup(r => r.GetByUserNameAsync("mehmet", It.IsAny<CancellationToken>())).ReturnsAsync(user);
        repoMock.Setup(r => r.SaveChangesAsync(It.IsAny<CancellationToken>())).Returns(Task.CompletedTask);

        var service = CreateUserService(repoMock);

        var result = await service.Login(new LoginDto
        {
            UserName = "  mehmet  ",
            Password = rawPassword
        });

        Assert.Equal(ServiceResultStatus.Ok, result.Status);
        Assert.NotNull(result.Data);
        Assert.False(string.IsNullOrWhiteSpace(result.Data.AccessToken));
        Assert.False(string.IsNullOrWhiteSpace(result.Data.RefreshToken));

        var parsedJwt = new JwtSecurityTokenHandler().ReadJwtToken(result.Data.AccessToken);
        Assert.Equal("mehmet", parsedJwt.Claims.First(c => c.Type == ClaimTypes.Name).Value);
        Assert.Equal("42", parsedJwt.Claims.First(c => c.Type == ClaimTypes.NameIdentifier).Value);

        Assert.Equal(RefreshTokenHasher.Hash(result.Data.RefreshToken), user.RefreshToken);
        Assert.NotNull(user.RefreshTokenExpiryTime);
        Assert.True(user.RefreshTokenExpiryTime > DateTime.UtcNow.AddDays(6));
        repoMock.Verify(r => r.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Login_WithWrongPassword_ReturnsUnauthorized_WithoutSaving()
    {
        var user = new User
        {
            Id = 10,
            UserName = "mehmet",
            Email = "mehmet@example.com",
            Password = PasswordHasher.HashPassword("Correct#Pass1")
        };

        var repoMock = new Mock<IUserRepository>();
        repoMock.Setup(r => r.GetByUserNameAsync("mehmet", It.IsAny<CancellationToken>())).ReturnsAsync(user);

        var service = CreateUserService(repoMock);

        var result = await service.Login(new LoginDto
        {
            UserName = "mehmet",
            Password = "Wrong#Password1"
        });

        Assert.Equal(ServiceResultStatus.Unauthorized, result.Status);
        Assert.Null(user.RefreshToken);
        repoMock.Verify(r => r.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Login_WithUnknownUser_ReturnsUnauthorized()
    {
        var repoMock = new Mock<IUserRepository>();
        repoMock.Setup(r => r.GetByUserNameAsync("unknown", It.IsAny<CancellationToken>())).ReturnsAsync((User?)null);

        var service = CreateUserService(repoMock);

        var result = await service.Login(new LoginDto
        {
            UserName = "unknown",
            Password = "Any#Password1"
        });

        Assert.Equal(ServiceResultStatus.Unauthorized, result.Status);
        repoMock.Verify(r => r.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Login_WithEmptyCredentials_ReturnsUnauthorized_WithoutQueryingRepository()
    {
        var repoMock = new Mock<IUserRepository>();
        var service = CreateUserService(repoMock);

        var result = await service.Login(new LoginDto
        {
            UserName = "   ",
            Password = ""
        });

        Assert.Equal(ServiceResultStatus.Unauthorized, result.Status);
        repoMock.Verify(r => r.GetByUserNameAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Login_WithLegacySha256Password_SucceedsAndRehashesPassword()
    {
        const string rawPassword = "Legacy#Login1";
        byte[] legacyHash = SHA256.HashData(Encoding.UTF8.GetBytes(rawPassword));
        var user = new User
        {
            Id = 7,
            UserName = "legacyuser",
            Email = "legacy@example.com",
            Password = legacyHash
        };

        var repoMock = new Mock<IUserRepository>();
        repoMock.Setup(r => r.GetByUserNameAsync("legacyuser", It.IsAny<CancellationToken>())).ReturnsAsync(user);
        repoMock.Setup(r => r.SaveChangesAsync(It.IsAny<CancellationToken>())).Returns(Task.CompletedTask);

        var service = CreateUserService(repoMock);

        var result = await service.Login(new LoginDto
        {
            UserName = "legacyuser",
            Password = rawPassword
        });

        Assert.Equal(ServiceResultStatus.Ok, result.Status);
        Assert.NotEqual(legacyHash, user.Password);
        Assert.Equal(PasswordHashVerificationResult.Success, PasswordHasher.VerifyPassword(rawPassword, user.Password));
        repoMock.Verify(r => r.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Login_ForwardsCancellationTokenToRepository()
    {
        using var cts = new CancellationTokenSource();
        CancellationToken expectedToken = cts.Token;

        var repoMock = new Mock<IUserRepository>();
        repoMock.Setup(r => r.GetByUserNameAsync("mehmet", expectedToken))
            .ReturnsAsync((User?)null);

        var service = CreateUserService(repoMock);

        await service.Login(new LoginDto { UserName = "mehmet", Password = "Any#Password1" }, expectedToken);

        repoMock.Verify(r => r.GetByUserNameAsync("mehmet", expectedToken), Times.Once);
    }

    [Fact]
    public async Task RefreshToken_WithValidToken_RotatesAndReturnsNewTokens()
    {
        const string oldRefreshToken = "existing-valid-refresh-token";
        string oldHash = RefreshTokenHasher.Hash(oldRefreshToken);

        var user = new User
        {
            Id = 15,
            UserName = "mehmet",
            Email = "mehmet@example.com",
            Password = PasswordHasher.HashPassword("Vocardo#Login1"),
            RefreshToken = oldHash,
            RefreshTokenExpiryTime = DateTime.UtcNow.AddDays(3)
        };

        var repoMock = new Mock<IUserRepository>();
        repoMock.Setup(r => r.GetByRefreshTokenHashAsync(oldHash, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        repoMock.Setup(r => r.RotateRefreshTokenAsync(
                user.Id,
                oldHash,
                It.IsAny<string>(),
                It.IsAny<DateTime>(),
                It.IsAny<DateTime>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);

        var service = CreateUserService(repoMock);

        var result = await service.RefreshToken(new RefreshTokenDto { RefreshToken = oldRefreshToken });

        Assert.Equal(ServiceResultStatus.Ok, result.Status);
        Assert.NotNull(result.Data);
        Assert.False(string.IsNullOrWhiteSpace(result.Data.AccessToken));
        Assert.False(string.IsNullOrWhiteSpace(result.Data.RefreshToken));
        Assert.NotEqual(oldRefreshToken, result.Data.RefreshToken);
    }

    [Fact]
    public async Task RefreshToken_WithExpiredToken_ReturnsUnauthorized()
    {
        const string expiredToken = "expired-refresh-token";
        string expiredHash = RefreshTokenHasher.Hash(expiredToken);

        var user = new User
        {
            Id = 15,
            UserName = "mehmet",
            Email = "mehmet@example.com",
            Password = PasswordHasher.HashPassword("Vocardo#Login1"),
            RefreshToken = expiredHash,
            RefreshTokenExpiryTime = DateTime.UtcNow.AddMinutes(-5)
        };

        var repoMock = new Mock<IUserRepository>();
        repoMock.Setup(r => r.GetByRefreshTokenHashAsync(expiredHash, It.IsAny<CancellationToken>())).ReturnsAsync(user);

        var service = CreateUserService(repoMock);

        var result = await service.RefreshToken(new RefreshTokenDto { RefreshToken = expiredToken });

        Assert.Equal(ServiceResultStatus.Unauthorized, result.Status);
    }
}
