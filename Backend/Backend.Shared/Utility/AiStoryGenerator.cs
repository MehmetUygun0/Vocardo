using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace Backend.Utility
{
    public class AiStoryGenerator
    {
        private const long MaxAiResponseBytes = 1024 * 1024;
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly AiSettings _aiSettings;
        private readonly ILogger<AiStoryGenerator> _logger;

        public AiStoryGenerator(
            IOptions<AiSettings> aiOptions,
            IHttpClientFactory httpClientFactory,
            ILogger<AiStoryGenerator> logger)
        {
            _aiSettings = aiOptions.Value;
            _httpClientFactory = httpClientFactory;
            _logger = logger;
        }

        public async Task<string> GenerateStoryAsync(
            IEnumerable<string> words,
            string userLevel,
            CancellationToken cancellationToken = default)
        {
            if (string.IsNullOrWhiteSpace(_aiSettings.ApiKey))
            {
                throw new InvalidOperationException("Hikâye oluşturma servisi için AI API anahtarı eksik.");
            }

            if (string.IsNullOrWhiteSpace(_aiSettings.BaseUrl) ||
                !Uri.TryCreate(_aiSettings.BaseUrl, UriKind.Absolute, out Uri? baseEndpoint))
            {
                throw new InvalidOperationException("AI servis adresi geçersiz.");
            }

            if (string.IsNullOrWhiteSpace(_aiSettings.Model))
            {
                throw new InvalidOperationException("AI model ayarı eksik.");
            }

            if (_aiSettings.TimeoutSeconds <= 0)
            {
                throw new InvalidOperationException("AI zaman aşımı ayarı geçersiz.");
            }

            if (_aiSettings.MaxOutputTokens <= 0)
            {
                throw new InvalidOperationException("AI maksimum cevap token ayarı geçersiz.");
            }

            if (string.IsNullOrWhiteSpace(_aiSettings.StoryPromptTemplate))
            {
                throw new InvalidOperationException("Hikâye istemi şablonu eksik.");
            }

            Uri endpoint = BuildResponsesEndpoint(baseEndpoint);

            HttpClient client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(_aiSettings.TimeoutSeconds);
            client.MaxResponseContentBufferSize = MaxAiResponseBytes;
            client.DefaultRequestHeaders.Authorization =
                new AuthenticationHeaderValue("Bearer", _aiSettings.ApiKey);

            string prompt = _aiSettings.StoryPromptTemplate
                .Replace("{level}", userLevel, StringComparison.Ordinal)
                .Replace("{words}", string.Join(", ", words), StringComparison.Ordinal);

            var payload = new
            {
                model = _aiSettings.Model,
                input = prompt,
                reasoning = string.IsNullOrWhiteSpace(_aiSettings.ReasoningEffort)
                    ? null
                    : new { effort = _aiSettings.ReasoningEffort },
                max_output_tokens = _aiSettings.MaxOutputTokens,
                store = false
            };

            string jsonPayload = JsonSerializer.Serialize(payload);
            using StringContent content = new(jsonPayload, Encoding.UTF8, "application/json");
            using HttpResponseMessage response = await client.PostAsync(endpoint, content, cancellationToken);
            string responseString = await response.Content.ReadAsStringAsync(cancellationToken);

            if (!response.IsSuccessStatusCode)
            {
                string? providerErrorCode = ExtractProviderErrorCode(responseString);

                _logger.LogWarning(
                    "AI hikâye isteği başarısız. Sağlayıcı durum kodu: {ProviderStatusCode}, " +
                    "sağlayıcı hata kodu: {ProviderErrorCode}, model: {Model}, adres: {EndpointHost}",
                    (int)response.StatusCode,
                    providerErrorCode ?? "bilinmiyor",
                    _aiSettings.Model,
                    endpoint.Host);

                throw CreateProviderException(response.StatusCode);
            }

            using JsonDocument doc = JsonDocument.Parse(responseString);
            string? text = ExtractResponseText(doc.RootElement);

            if (string.IsNullOrWhiteSpace(text))
            {
                throw new InvalidOperationException("Hikâye metni oluşturulamadı.");
            }

            return text.Trim();
        }

        private static AiProviderException CreateProviderException(HttpStatusCode providerStatusCode)
        {
            return providerStatusCode switch
            {
                HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden => new AiProviderException(
                    503,
                    "Hikâye servisi API anahtarı geçersiz veya yetkisiz. AI:ApiKey ayarını kontrol et."),
                HttpStatusCode.PaymentRequired => new AiProviderException(
                    503,
                    "Hikâye servisi kredisi yetersiz. AI sağlayıcı hesabını kontrol et."),
                HttpStatusCode.TooManyRequests => new AiProviderException(
                    429,
                    "Hikâye servisi istek sınırına ulaştı. Lütfen biraz sonra tekrar dene."),
                HttpStatusCode.BadRequest or HttpStatusCode.NotFound or HttpStatusCode.UnprocessableEntity =>
                    new AiProviderException(
                        502,
                        "Hikâye servisi model veya istek ayarını kabul etmedi. AI yapılandırmasını kontrol et."),
                _ => new AiProviderException(
                    502,
                    "Hikâye servisi geçerli bir yanıt vermedi. Lütfen biraz sonra tekrar dene.")
            };
        }

        private static string? ExtractProviderErrorCode(string responseBody)
        {
            if (string.IsNullOrWhiteSpace(responseBody))
            {
                return null;
            }

            try
            {
                using JsonDocument doc = JsonDocument.Parse(responseBody);
                if (!doc.RootElement.TryGetProperty("error", out JsonElement errorElement) ||
                    errorElement.ValueKind != JsonValueKind.Object ||
                    !errorElement.TryGetProperty("code", out JsonElement codeElement))
                {
                    return null;
                }

                return codeElement.ValueKind switch
                {
                    JsonValueKind.String => codeElement.GetString(),
                    JsonValueKind.Number => codeElement.GetRawText(),
                    _ => null
                };
            }
            catch (JsonException)
            {
                return null;
            }
        }

        private static Uri BuildResponsesEndpoint(Uri baseEndpoint)
        {
            string endpoint = baseEndpoint.ToString().TrimEnd('/');

            if (!endpoint.EndsWith("/responses", StringComparison.OrdinalIgnoreCase))
            {
                endpoint = $"{endpoint}/responses";
            }

            return new Uri(endpoint, UriKind.Absolute);
        }

        private static string? ExtractResponseText(JsonElement root)
        {
            if (root.TryGetProperty("output_text", out JsonElement outputTextElement) &&
                outputTextElement.ValueKind == JsonValueKind.String)
            {
                return outputTextElement.GetString();
            }

            if (!root.TryGetProperty("output", out JsonElement outputElement) ||
                outputElement.ValueKind != JsonValueKind.Array)
            {
                return null;
            }

            foreach (JsonElement outputItem in outputElement.EnumerateArray())
            {
                if (!outputItem.TryGetProperty("content", out JsonElement contentElement) ||
                    contentElement.ValueKind != JsonValueKind.Array)
                {
                    continue;
                }

                foreach (JsonElement contentItem in contentElement.EnumerateArray())
                {
                    if (contentItem.TryGetProperty("text", out JsonElement textElement) &&
                        textElement.ValueKind == JsonValueKind.String)
                    {
                        return textElement.GetString();
                    }
                }
            }

            return null;
        }
    }

    public sealed class AiProviderException : Exception
    {
        public AiProviderException(int clientStatusCode, string message)
            : base(message)
        {
            ClientStatusCode = clientStatusCode;
        }

        public int ClientStatusCode { get; }
    }
}
