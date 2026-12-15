namespace Backend.Utility
{
    public static class RateLimitPolicies
    {
        public const string SensitiveAuthentication = "sensitive-authentication";
        public const string Login = "login";
        public const string RefreshToken = "refresh-token";
        public const string AiGeneration = "ai-generation";
    }
}
