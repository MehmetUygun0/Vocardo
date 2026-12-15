using Backend.Utility;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using System.Net;

namespace Backend.Controllers
{
    [ApiController]
    [AllowAnonymous]
    [Route("")]
    public class LegalController : ControllerBase
    {
        private readonly EmailSettings _emailSettings;

        public LegalController(IOptions<EmailSettings> emailOptions)
        {
            _emailSettings = emailOptions.Value;
        }

        [HttpGet("privacy-policy")]
        public IActionResult PrivacyPolicy()
        {
            string contactEmail = WebUtility.HtmlEncode(GetContactEmail());
            string body = $"""
                <h1>Vocardo Gizlilik Politikası</h1>
                <p class="meta">Son güncelleme: 2 Aralık 2026</p>

                <p>Bu Gizlilik Politikası, <strong>Vocardo</strong> mobil uygulamasını ("Uygulama") kullandığınızda hangi verilerin toplandığını, nasıl kullanıldığını ve haklarınızı açıklar.</p>

                <h2>1. Toplanan Veriler</h2>
                <ul>
                  <li><strong>Hesap Bilgileri:</strong> Kullanıcı adınız, e-posta adresiniz, karma (hash) olarak saklanan parolanız veya Google ile Giriş kullanmanız durumunda Google hesap kimliğiniz.</li>
                  <li><strong>Öğrenme ve İlerleme Verileri:</strong> Seçtiğiniz dil seviyesi (A1–C1), günlük kelime hedefiniz, kelime öğrenme/tekrar adımlarınız, okuma pratiği ilerlemeniz ve günlük çalışma seriniz.</li>
                  <li><strong>Cihaz İçi Tercihler:</strong> Tema seçimi (açık/koyu mod), yazı tipi boyutu, uygulama içi oluşturulan hikâye geçmişi ve oturum belirteçleri cihazınızda güvenli şekilde saklanır.</li>
                </ul>

                <h2>2. Verilerin Kullanım Amaçları</h2>
                <ul>
                  <li>Hesabınızı oluşturmak, oturumunuzu güvenli biçimde yönetmek ve şifre sıfırlama taleplerinizi tamamlamak,</li>
                  <li>Kelime tekrar zamanlamasını, okuma seviyesini ve günlük çalışma takibini kişiselleştirmek,</li>
                  <li>Uygulama güvenliğini sağlamak ve kötüye kullanımı önlemek.</li>
                </ul>

                <h2>3. Üçüncü Taraf Hizmetler</h2>
                <ul>
                  <li><strong>Google ile Giriş (Google Sign-In):</strong> Google hesabınızla giriş yapmayı seçtiğinizde kimlik doğrulaması için Google kimlik belirteci doğrulanır.</li>
                  <li><strong>Yapay Zekâ Hikâye Oluşturma:</strong> "Hikâye Oluştur" özelliğini kullandığınızda, seçilen seviye ve pratik kelimeleri hikâye üretilmesi amacıyla yapay zekâ servis sağlayıcısına iletilir; adınız, e-posta adresiniz veya parolanız gönderilmez.</li>
                </ul>

                <h2>4. Veri Saklama ve Güvenlik</h2>
                <p>Verileriniz şifreli bağlantılar (HTTPS) üzerinden aktarılır, parolalar tek yönlü kriptografik özet (hash) olarak saklanır ve yetkisiz erişime karşı korunur. Kişisel verileriniz üçüncü taraflara satılmaz.</p>

                <h2>5. Hesap ve Veri Silme Haklarınız</h2>
                <p>Hesabınızı ve ilişkili tüm öğrenme verilerinizi uygulama içerisindeki <strong>Ayarlar &gt; Hesap &gt; Hesabımı sil</strong> adımlarını izleyerek istediğiniz zaman kalıcı olarak silebilirsiniz. Ayrıca <a href="/account-deletion">Hesap Silme Bilgisi</a> sayfasından veya e-posta yoluyla bizimle iletişime geçerek destek alabilirsiniz.</p>

                <h2>6. Çocukların Gizliliği</h2>
                <p>Vocardo 13 yaşın altındaki çocuklara yönelik değildir ve bilerek çocuklardan kişisel veri toplamaz.</p>

                <h2>7. İletişim</h2>
                <p>Gizlilik politikası veya verilerinizle ilgili sorularınız için bize ulaşabilirsiniz: <a href="mailto:{contactEmail}">{contactEmail}</a></p>
                """;

            return Content(BuildHtmlPage("Vocardo - Gizlilik Politikası", body), "text/html; charset=utf-8");
        }

        [HttpGet("account-deletion")]
        public IActionResult AccountDeletion()
        {
            string contactEmail = WebUtility.HtmlEncode(GetContactEmail());
            string body = $"""
                <h1>Vocardo Hesap ve Veri Silme</h1>
                <p class="meta">Son güncelleme: 2 Aralık 2026</p>

                <p>Vocardo hesabınızı ve hesabınıza bağlı tüm verileri doğrudan uygulama içerisinden kalıcı olarak silebilirsiniz.</p>

                <h2>Uygulama İçinden Hesap Silme Adımları</h2>
                <ol>
                  <li>Vocardo uygulamasını açın ve hesabınıza giriş yapın.</li>
                  <li>Alt menüden <strong>Ayarlar</strong> sekmesine dokunun.</li>
                  <li><strong>Hesap</strong> bölümüne ilerleyin ve <strong>Hesabımı sil</strong> butonuna dokunun.</li>
                  <li>Onay adımlarını tamamlayın.</li>
                </ol>

                <h2>Silinen Veriler</h2>
                <p>Hesabınızı sildiğinizde kullanıcı adınız, e-posta adresiniz, parola/Google bağlantı bilgileriniz, kelime öğrenme ilerlemeniz, okuma pratiği kayıtlarınız ve günlük aktivite geçmişiniz sunucudan kalıcı olarak silinir.</p>

                <h2>Destek</h2>
                <p>Uygulamaya erişemiyorsanız hesabınızın silinmesini talep etmek için kayıtlı e-posta adresinizden <a href="mailto:{contactEmail}">{contactEmail}</a> adresine yazabilirsiniz.</p>
                """;

            return Content(BuildHtmlPage("Vocardo - Hesap Silme", body), "text/html; charset=utf-8");
        }

        private string GetContactEmail()
        {
            return string.IsNullOrWhiteSpace(_emailSettings.Address)
                ? "hoppacik1925@gmail.com"
                : _emailSettings.Address.Trim();
        }

        private static string BuildHtmlPage(string title, string bodyContent)
        {
            string encodedTitle = WebUtility.HtmlEncode(title);
            return $$"""
                <!DOCTYPE html>
                <html lang="tr">
                <head>
                  <meta charset="utf-8" />
                  <meta name="viewport" content="width=device-width, initial-scale=1" />
                  <title>{{encodedTitle}}</title>
                  <style>
                    body {
                      margin: 0;
                      padding: 24px 16px;
                      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                      background: #f4f7fb;
                      color: #0f172a;
                      line-height: 1.65;
                    }
                    main {
                      max-width: 760px;
                      margin: 0 auto;
                      background: #ffffff;
                      border: 1px solid #e6edf6;
                      border-radius: 20px;
                      padding: 28px 24px;
                    }
                    h1 { margin-top: 0; font-size: 28px; color: #0f172a; }
                    h2 { margin-top: 24px; font-size: 19px; color: #1d4ed8; }
                    .meta { color: #64748b; font-size: 14px; margin-bottom: 18px; }
                    ul, ol { padding-left: 20px; }
                    li { margin-bottom: 8px; }
                    a { color: #2563eb; }
                  </style>
                </head>
                <body>
                  <main>
                    {{bodyContent}}
                  </main>
                </body>
                </html>
                """;
        }
    }
}
