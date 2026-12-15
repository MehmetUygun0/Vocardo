namespace Backend.Utility
{
    public class RabbitMqSettings
    {
        public const string SectionName = "RabbitMq";

        public string Host { get; set; } = "localhost";
        public ushort Port { get; set; } = 5672;
        public string VirtualHost { get; set; } = "/";
        public string Username { get; set; } = "guest";
        public string Password { get; set; } = "guest";
        public int ConcurrentMessageLimit { get; set; } = 8;
        public int PrefetchCount { get; set; } = 16;
    }
}
