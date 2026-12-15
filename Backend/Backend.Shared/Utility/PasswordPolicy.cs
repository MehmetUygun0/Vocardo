namespace Backend.Utility
{
    public static class PasswordPolicy
    {
        public const int MinimumLength = 8;
        public const int MaximumLength = 128;

        public const string RequirementsMessage =
            "Şifre 8-128 karakter olmalı; en az bir büyük harf, bir küçük harf, bir rakam ve bir özel karakter içermeli, boşluk içermemelidir.";

        public static bool IsValid(string? password)
        {
            if (string.IsNullOrEmpty(password) ||
                password.Length < MinimumLength ||
                password.Length > MaximumLength ||
                password.Any(char.IsWhiteSpace))
            {
                return false;
            }

            return password.Any(char.IsUpper) &&
                   password.Any(char.IsLower) &&
                   password.Any(char.IsDigit) &&
                   password.Any(character => !char.IsLetterOrDigit(character));
        }
    }
}
