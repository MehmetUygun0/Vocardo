using System.Security.Cryptography;
using System.Text;

namespace Backend.Utility
{
    internal static class LegacyPasswordHasher
    {
        public static bool VerifyPassword(string password, byte[] hash)
        {
            byte[] computedHash = SHA256.HashData(Encoding.UTF8.GetBytes(password));
            return CryptographicOperations.FixedTimeEquals(computedHash, hash);
        }
    }
}
