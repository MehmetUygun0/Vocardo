using System.Buffers.Binary;
using System.Security.Cryptography;

namespace Backend.Utility
{
    public enum PasswordHashVerificationResult
    {
        Failed,
        Success,
        SuccessRehashNeeded
    }

    public static class PasswordHasher
    {
        private const byte FormatMarker = 1;
        private const int SaltSize = 16;
        private const int HashSize = 32;
        private const int IterationCount = 210_000;
        private const int HeaderSize = 1 + sizeof(int);
        private const int FormattedHashSize = HeaderSize + SaltSize + HashSize;
        private const int LegacySha256HashSize = 32;

        public static byte[] HashPassword(string password)
        {
            byte[] salt = RandomNumberGenerator.GetBytes(SaltSize);
            byte[] subkey = Rfc2898DeriveBytes.Pbkdf2(
                password,
                salt,
                IterationCount,
                HashAlgorithmName.SHA256,
                HashSize);

            byte[] output = new byte[FormattedHashSize];
            output[0] = FormatMarker;
            BinaryPrimitives.WriteInt32BigEndian(output.AsSpan(1, sizeof(int)), IterationCount);
            salt.CopyTo(output.AsSpan(HeaderSize, SaltSize));
            subkey.CopyTo(output.AsSpan(HeaderSize + SaltSize, HashSize));

            return output;
        }

        public static PasswordHashVerificationResult VerifyPassword(string password, byte[] storedHash)
        {
            if (storedHash.Length == LegacySha256HashSize)
            {
                return LegacyPasswordHasher.VerifyPassword(password, storedHash)
                    ? PasswordHashVerificationResult.SuccessRehashNeeded
                    : PasswordHashVerificationResult.Failed;
            }

            if (storedHash.Length != FormattedHashSize || storedHash[0] != FormatMarker)
            {
                return PasswordHashVerificationResult.Failed;
            }

            int iterations = BinaryPrimitives.ReadInt32BigEndian(storedHash.AsSpan(1, sizeof(int)));
            if (iterations <= 0)
            {
                return PasswordHashVerificationResult.Failed;
            }

            ReadOnlySpan<byte> salt = storedHash.AsSpan(HeaderSize, SaltSize);
            ReadOnlySpan<byte> expectedSubkey = storedHash.AsSpan(HeaderSize + SaltSize, HashSize);
            byte[] actualSubkey = Rfc2898DeriveBytes.Pbkdf2(
                password,
                salt,
                iterations,
                HashAlgorithmName.SHA256,
                HashSize);

            bool isValid = CryptographicOperations.FixedTimeEquals(actualSubkey, expectedSubkey);
            if (!isValid)
            {
                return PasswordHashVerificationResult.Failed;
            }

            return iterations < IterationCount
                ? PasswordHashVerificationResult.SuccessRehashNeeded
                : PasswordHashVerificationResult.Success;
        }
    }
}
