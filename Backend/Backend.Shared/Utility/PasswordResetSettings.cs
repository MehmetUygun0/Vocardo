namespace Backend.Utility
{
    public class PasswordResetSettings
    {
        public const string SectionName = "PasswordReset";

        public int CodeMinValue { get; set; }
        public int CodeMaxValue { get; set; }
        public int CodeLifetimeMinutes { get; set; }
    }
}
