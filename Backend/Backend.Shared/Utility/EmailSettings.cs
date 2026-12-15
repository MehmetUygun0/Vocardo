namespace Backend.Utility
{
    public class EmailSettings
    {
        public const string SectionName = "Email";

        public string Address { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
        public string Host { get; set; } = string.Empty;
        public int Port { get; set; }
        public bool EnableSsl { get; set; } = true;
        public string SenderName { get; set; } = "Vocardo";
        public string ResetCodeSubject { get; set; } = "Sifre Sifirlama Kodu";
        public string ResetCodeBodyTemplate { get; set; } = "Sifreni sifirlamak icin kodun: {code}. Bu kod {minutes} dakika gecerlidir.";
        public bool IsBodyHtml { get; set; }
    }
}
