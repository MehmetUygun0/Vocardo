using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using System.Globalization;
using System.Net;
using System.Net.Mail;

namespace Backend.Utility
{
    public class EmailService
    {
        private readonly EmailSettings _emailSettings;
        private readonly PasswordResetSettings _passwordResetSettings;
        private readonly ILogger<EmailService> _logger;

        public EmailService(
            IOptions<EmailSettings> emailOptions,
            IOptions<PasswordResetSettings> passwordResetOptions,
            ILogger<EmailService> logger)
        {
            _emailSettings = emailOptions.Value;
            _passwordResetSettings = passwordResetOptions.Value;
            _logger = logger;
        }

        public async Task SendResetCodeAsync(string email, int code)
        {
            ValidateSettings();

            using var smtpClient = new SmtpClient(_emailSettings.Host)
            {
                Port = _emailSettings.Port,
                Credentials = new NetworkCredential(_emailSettings.Address, GetCredentialPassword()),
                EnableSsl = true,
            };

            using var mailMessage = new MailMessage
            {
                From = new MailAddress(_emailSettings.Address, _emailSettings.SenderName),
                Subject = _emailSettings.ResetCodeSubject,
                Body = BuildResetCodeBody(code),
                IsBodyHtml = _emailSettings.IsBodyHtml,
            };

            mailMessage.To.Add(email);

            await smtpClient.SendMailAsync(mailMessage);
            _logger.LogInformation("Password reset email sent.");
        }

        private void ValidateSettings()
        {
            if (string.IsNullOrWhiteSpace(_emailSettings.Address) ||
                string.IsNullOrWhiteSpace(_emailSettings.Password) ||
                string.IsNullOrWhiteSpace(_emailSettings.Host) ||
                string.IsNullOrWhiteSpace(_emailSettings.SenderName) ||
                string.IsNullOrWhiteSpace(_emailSettings.ResetCodeSubject) ||
                string.IsNullOrWhiteSpace(_emailSettings.ResetCodeBodyTemplate) ||
                !_emailSettings.EnableSsl ||
                _emailSettings.Port <= 0 ||
                _passwordResetSettings.CodeLifetimeMinutes <= 0)
            {
                throw new InvalidOperationException("E-posta ayarlari eksik veya gecersiz.");
            }
        }

        private string BuildResetCodeBody(int code)
        {
            return _emailSettings.ResetCodeBodyTemplate
                .Replace("{code}", code.ToString(CultureInfo.InvariantCulture), StringComparison.Ordinal)
                .Replace(
                    "{minutes}",
                    _passwordResetSettings.CodeLifetimeMinutes.ToString(CultureInfo.InvariantCulture),
                    StringComparison.Ordinal);
        }

        private string GetCredentialPassword()
        {
            if (_emailSettings.Host.Contains("gmail.com", StringComparison.OrdinalIgnoreCase))
            {
                return _emailSettings.Password.Replace(" ", string.Empty, StringComparison.Ordinal);
            }

            return _emailSettings.Password;
        }
    }
}
