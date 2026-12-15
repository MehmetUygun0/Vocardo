using System.Security.Cryptography;
using System.Text;

namespace Backend.Utility
{
    public static class RefreshTokenHasher
    {
        public static string Hash(string token)
        {
            byte[] hash = System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(token));
            return Convert.ToBase64String(hash);
        }
    }
}
