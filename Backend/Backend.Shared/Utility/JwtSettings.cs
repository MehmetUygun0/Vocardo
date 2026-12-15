namespace Backend.Utility
{
    public class JwtSettings
    {
        public const string SectionName = "Jwt";

        public string SecretKey { get; set; } = string.Empty;
        public string Issuer { get; set; } = "myApp";
        public string Audience { get; set; } = "myAppUsers";
        public int AccessTokenMinutes { get; set; } = 60;
        public int RefreshTokenDays { get; set; } = 30;
    }
}
