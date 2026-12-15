using System.Security.Cryptography;
using System.Text;
using Backend.Utility;

namespace Backend.Tests;

public class PasswordTests
{
    [Theory]
    [InlineData("Vocardo1!")]
    [InlineData("Strong#Pass2026")]
    [InlineData("aB3$efgh")]
    public void PasswordPolicy_IsValid_ReturnsTrue_ForValidPasswords(string password)
    {
        Assert.True(PasswordPolicy.IsValid(password));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("Short1!")]               // < 8 chars
    [InlineData("alllowercase1!")]        // missing uppercase
    [InlineData("ALLUPPERCASE1!")]        // missing lowercase
    [InlineData("NoDigitsHere!")]         // missing digit
    [InlineData("NoSpecialChar1")]        // missing special character
    [InlineData("Has Space1!")]           // contains whitespace
    public void PasswordPolicy_IsValid_ReturnsFalse_ForInvalidPasswords(string? password)
    {
        Assert.False(PasswordPolicy.IsValid(password));
    }

    [Fact]
    public void PasswordPolicy_IsValid_ReturnsFalse_WhenPasswordExceedsMaxLength()
    {
        string tooLongPassword = "Aa1!" + new string('x', PasswordPolicy.MaximumLength);

        Assert.False(PasswordPolicy.IsValid(tooLongPassword));
    }

    [Fact]
    public void PasswordHasher_HashAndVerify_SucceedsWithUniqueSalts()
    {
        const string password = "Vocardo#Password1";

        byte[] firstHash = PasswordHasher.HashPassword(password);
        byte[] secondHash = PasswordHasher.HashPassword(password);

        Assert.NotEqual(firstHash, secondHash);
        Assert.Equal(PasswordHashVerificationResult.Success, PasswordHasher.VerifyPassword(password, firstHash));
        Assert.Equal(PasswordHashVerificationResult.Success, PasswordHasher.VerifyPassword(password, secondHash));
    }

    [Fact]
    public void PasswordHasher_VerifyPassword_ReturnsFailed_ForWrongPassword()
    {
        byte[] hash = PasswordHasher.HashPassword("Vocardo#Password1");

        var result = PasswordHasher.VerifyPassword("Wrong#Password1", hash);

        Assert.Equal(PasswordHashVerificationResult.Failed, result);
    }

    [Fact]
    public void PasswordHasher_VerifyPassword_ReturnsSuccessRehashNeeded_ForLegacySha256Hash()
    {
        const string password = "Legacy#Password1";
        byte[] legacySha256Hash = SHA256.HashData(Encoding.UTF8.GetBytes(password));

        var validResult = PasswordHasher.VerifyPassword(password, legacySha256Hash);
        var invalidResult = PasswordHasher.VerifyPassword("Other#Password1", legacySha256Hash);

        Assert.Equal(PasswordHashVerificationResult.SuccessRehashNeeded, validResult);
        Assert.Equal(PasswordHashVerificationResult.Failed, invalidResult);
    }

    [Fact]
    public void PasswordHasher_VerifyPassword_ReturnsFailed_ForCorruptedHash()
    {
        byte[] corruptedHash = [0, 1, 2, 3, 4];

        var result = PasswordHasher.VerifyPassword("Vocardo#Password1", corruptedHash);

        Assert.Equal(PasswordHashVerificationResult.Failed, result);
    }
}
