# Sistem Mimarisi ve Tasarım Dokümanı — Vocardo Backend

## 1. Genel Bakış

**Vocardo**, günlük kelime çalışması (6 adımlı aralıklı tekrar), çoktan seçmeli pratik, seviyeye uyarlanabilir okuma egzersizleri, CEFR tabanlı kelime kütüphanesi, Wordle ve yapay zekâ destekli **Word Chain** hikâye üretimi sunan bir İngilizce öğrenme platformudur.

Backend mimarisi **ASP.NET Core (.NET 10)** üzerinde üç ana projeden oluşur:
- **`Backend`** (`Backend/Backend`): İstemci isteklerini karşılayan REST API ve **SignalR** (`NotificationHub`) katmanı.
- **`Backend.Worker`** (`Backend/Backend.Worker`): Uzun süren veya yüksek hacimli işlemleri **RabbitMQ + MassTransit** kuyruklarından tüketen arka plan işçisi.
- **`Backend.Shared`** (`Backend/Backend.Shared`): Her iki servisin paylaştığı EF Core `AppDbContext`, migration'lar, domain modelleri, DTO'lar, repository'ler, mesaj kontratları (`QueueContracts`) ve yardımcı servisler (`Utility`).

---

## 2. Yüksek Seviyeli Sistem Mimarisi

```mermaid
flowchart TD
    Client["İstemci - Expo / React Native (iOS, Android, Web)"]
    Nginx["Host Nginx Reverse Proxy (HTTPS + ForwardedHeaders)"]

    subgraph API["Backend API - ASP.NET Core (.NET 10) - 127.0.0.1:8080"]
        MW["Middleware: ForwardedHeaders, ExceptionHandler, RateLimiter, CORS, JWT Auth"]
        Controllers["Controllers: User, Word, Practice, WordChain, Wordle, Dashboard, Legal"]
        Services["Services: User, Word, Practice, WordChain, Wordle, Dashboard"]
        Hub["SignalR Hub: /hubs/notifications (NotificationHub)"]
        ApiConsumer["StoryGenerationCompletedConsumer"]
    end

    subgraph Broker["RabbitMQ 4 (MassTransit)"]
        QStory["worker-story-generation"]
        QEmail["worker-email"]
        QWord["worker-daily-word-results"]
        QPractice["worker-practice-activity"]
        QReading["worker-reading-progress"]
        QNotify["api-story-notifications"]
    end

    subgraph Worker["Backend.Worker - .NET 10 Generic Host"]
        CStory["GenerateStoryConsumer"]
        CEmail["SendResetEmailConsumer"]
        CWord["SaveDailyWordResultConsumer"]
        CPractice["SavePracticeActivityConsumer"]
        CReading["SaveReadingProgressConsumer"]
        HB["HeartbeatService (/tmp/worker-heartbeat)"]
    end

    subgraph Data["PostgreSQL 18 (vocardo_postgres_data)"]
        DB["AppDbContext (AddDbContextPool)"]
    end

    subgraph External["Harici Servisler"]
        OpenAI["OpenAI Responses API (gpt-5-nano)"]
        SMTP["Gmail SMTP (STARTTLS :587)"]
        Google["Google OAuth2 (ID Token Verification)"]
    end

    Client -->|"HTTPS REST + SignalR"| Nginx
    Nginx -->|"HTTP 127.0.0.1:8080"| MW
    MW --> Controllers
    Controllers --> Services
    Services <--> DB
    Services -->|"Google ID Token"| Google

    Services -->|"GenerateStoryCommand"| QStory
    Services -->|"SendResetEmailCommand"| QEmail
    Services -->|"SaveDailyWordResultCommand"| QWord
    Services -->|"SavePracticeActivityCommand"| QPractice
    Services -->|"SaveReadingProgressCommand"| QReading

    QStory --> CStory
    QEmail --> CEmail
    QWord --> CWord
    QPractice --> CPractice
    QReading --> CReading

    CStory -->|"Story Prompt"| OpenAI
    CStory <--> DB
    CStory -->|"StoryGenerationCompletedEvent"| QNotify
    QNotify --> ApiConsumer
    ApiConsumer --> Hub
    Hub -->|"StoryGenerationCompleted"| Client

    CEmail -->|"Reset Code Email"| SMTP
    CWord <--> DB
    CPractice <--> DB
    CReading <--> DB
```

---

## 3. Uçtan Uca İstek Akışları

### 3.1 Asenkron AI Hikâye Üretimi (`WordChain`)

Yapay zekâ çağrısı HTTP isteğini bloklamaz; API işi hemen kuyruğa alıp `202 Accepted` + `jobId` döner. İstemci işi hem `GET /api/WordChain/jobs/{jobId}` üzerinden takip edebilir hem de SignalR bildirimi alabilir.

```mermaid
sequenceDiagram
    actor U as Kullanıcı (Mobil/Web)
    participant API as WordChainController / Service
    participant DB as PostgreSQL (StoryJobs)
    participant MQ as RabbitMQ
    participant W as GenerateStoryConsumer
    participant AI as OpenAI Responses API
    participant HUB as NotificationHub (SignalR)

    U->>API: GET /api/WordChain/get-word-chain (JWT)
    API->>DB: Aday kelimeleri ve kullanıcı seviyesini oku
    API->>DB: StoryJob oluştur (Status = Pending)
    API->>MQ: Publish GenerateStoryCommand
    API-->>U: 202 Accepted { jobId, status: "Pending" }

    MQ->>W: worker-story-generation mesajını ilet
    W->>AI: AiStoryGenerator.GenerateStoryAsync(words, level)
    alt AI Başarılı
        AI-->>W: İngilizce hikâye metni
        W->>DB: StoryJob güncelle (Status = Completed, Story)
        W->>MQ: Publish StoryGenerationCompletedEvent (Succeeded = true)
    else AI / Konfigürasyon Hatası
        W->>DB: StoryJob güncelle (Status = Failed, ErrorMessage)
        W->>MQ: Publish StoryGenerationCompletedEvent (Succeeded = false)
    end

    MQ->>HUB: StoryGenerationCompletedConsumer -> User(userId)
    HUB-->>U: SignalR event: StoryGenerationCompleted
    U->>API: GET /api/WordChain/jobs/{jobId} (polling)
    API->>DB: StoryJob oku
    API-->>U: 200 OK { jobId, status, story, errorMessage }
```

### 3.2 Şifre Sıfırlama Akışı (Asenkron E-posta)

```mermaid
sequenceDiagram
    actor U as Kullanıcı
    participant API as UserController / UserService
    participant Cache as IMemoryCache
    participant MQ as RabbitMQ (worker-email)
    participant W as SendResetEmailConsumer
    participant SMTP as SMTP Sunucusu

    U->>API: POST /api/User/forgot-password (Rate Limited)
    API->>Cache: 6 haneli sıfırlama kodunu TTL ile sakla
    API->>MQ: Publish SendResetEmailCommand
    API-->>U: 200 OK (kod süresi bilgisiyle)

    MQ->>W: worker-email mesajını ilet (retry: 2s, 5s, 15s)
    W->>SMTP: EmailService.SendResetCodeAsync(email, code)

    U->>API: POST /api/User/reset-password { identifier, code, newPassword }
    API->>Cache: Kodu doğrula ve tüket
    API-->>U: 200 OK (şifre güncellendi, geçmiş kaydedildi)
```

---

## 4. Veritabanı Tasarımı (`AppDbContext`)

Veritabanı erişimi **PostgreSQL 18** üzerinde `AddDbContextPool<AppDbContext>` ile havuzlanmıştır (`Backend.Shared/Data/AppDbContext.cs`).

| Tablo (`DbSet`) | Amaç | Önemli İndeksler ve Kısıtlar |
| :--- | :--- | :--- |
| `Users` | Kullanıcı kimlik, hash'lenmiş şifre, Google subject ve refresh token | Unique: `Email` (max 254), `UserName`, filtered unique: `GoogleSubject`, `RefreshToken` (max 64) |
| `UserProgressSettings` | Kullanıcının aktif CEFR seviyesi, günlük yeni kelime hedefi ve tema tercihi | Unique: `UserId`, `SkipCountsOfUsers` ile Cascade silme |
| `SkipCountsOfUsers` | Kullanıcının her CEFR seviyesindeki kelime/okuma ofseti | Unique composite: `(UserId, UserLevel)` |
| `Words` | A1–C1 CEFR kelime sözlüğü ve örnek cümleler | Index: `Level` |
| `UserWordProgresses` | 6 adımlı aralıklı tekrar (SRS) ilerlemesi ve sonraki tekrar tarihi | Unique: `(UserId, WordId)`; Composite: `(UserId, IsLearned, NextReviewDate)`, `(UserId, CreateAt)` |
| `UserDailyActivities` | Günlük çalışma/pratik aktivitesi ve seri (streak) hesabı | Unique: `(UserId, ActivityDate)`, Cascade silme |
| `UserPasswordHistories` | Şifre tekrarını engellemek için geçmiş şifre hash kayıtları | Composite: `(UserId, ChangedAtUtc)`, Cascade silme |
| `StoryJobs` | Asenkron AI hikâye üretim işlerinin durum (`Pending`/`Completed`/`Failed`) ve çıktısı | Composite: `(UserId, CreatedAtUtc)` |
| `Tr2En` | 473.000+ İngilizce–Türkçe okuma pratiği ve kütüphane cümle arşivi | Seviye aralıkları (`ReadingLevelRanges`) üzerinden sorgulanır |

---

## 5. Kuyruk ve Arka Plan İşçi Mimarisi (`Backend.Worker`)

`Backend.Worker` (`Backend/Backend.Worker/Program.cs`), MassTransit üzerinden 5 ayrı RabbitMQ kuyruğunu dinler. Tüm kuyruklar `RabbitMq:PrefetchCount` (varsayılan `16`) ve `RabbitMq:ConcurrentMessageLimit` (varsayılan `8`) sınırlarıyla çalışır.

| Kuyruk Adı | Consumer | Mesaj Kontratı | Retry Politikası |
| :--- | :--- | :--- | :--- |
| `worker-story-generation` | `GenerateStoryConsumer` | `GenerateStoryCommand` | `2s`, `5s` |
| `worker-email` | `SendResetEmailConsumer` | `SendResetEmailCommand` | `2s`, `5s`, `15s` |
| `worker-daily-word-results` | `SaveDailyWordResultConsumer` | `SaveDailyWordResultCommand` | `1s`, `3s`, `10s` |
| `worker-practice-activity` | `SavePracticeActivityConsumer` | `SavePracticeActivityCommand` | `1s`, `3s`, `10s` |
| `worker-reading-progress` | `SaveReadingProgressConsumer` | `SaveReadingProgressCommand` | `1s`, `3s`, `10s` |

API tarafında ise `api-story-notifications` kuyruğu `StoryGenerationCompletedConsumer` tarafından dinlenerek tamamlanan hikâye olayları ilgili kullanıcının SignalR oturumuna iletilir.

Worker sağlığı, `HeartbeatService` aracılığıyla `/tmp/worker-heartbeat` dosyasının periyodik güncellenmesi ve Docker healthcheck kontrolüyle izlenir.

---

## 6. API Yüzeyi ve Katman Sorumlulukları

### 6.1 `Backend` (REST API & SignalR)
- **`Controllers/UserController.cs`** (`/api/User`): `register`, `login`, `google-login`, `forgot-password`, `reset-password`, `refresh`, `profile` (`GET`, `daily-words`, `users-level-update`, `theme`), `account` (`DELETE`).
- **`Controllers/WordController.cs`** (`/api/Word`): `daily-word`, `daily-word-result`, `test-result`, `library`.
- **`Controllers/PracticeController.cs`** (`/api/Practice`): `session`, `activity`, `reading/session`, `reading/library-samples`, `reading/progress`, `reading/adjust`.
- **`Controllers/WordChainController.cs`** (`/api/WordChain`): `get-word-chain` (`202 Accepted`), `jobs/{jobId:guid}`.
- **`Controllers/WordleController.cs`** (`/api/Wordle`): `new-game`.
- **`Controllers/DashboardController.cs`** (`/api/Dashboard`): `summary`.
- **`Controllers/LegalController.cs`**: `privacy-policy` ve `account-deletion` (`[AllowAnonymous]`).
- **`Hubs/NotificationHub.cs`**: `[Authorize]` korumalı SignalR hub'ı (`/hubs/notifications`; WebSocket bağlantılarında `access_token` query parametresini JWT middleware üzerinden okur).
- **Sağlık Uç Noktası**: `GET /health` (`AllowAnonymous`).

### 6.2 `Backend.Shared` (Ortak Çekirdek)
- **`Data/` & `Migrations/`**: `AppDbContext` ve EF Core şema geçişleri.
- **`Repositories/`**: `UserRepository`, `WordRepository`, `PracticeRepository`, `WordChainRepository`, `WordleRepository`, `DashboardRepository`, `UserProgressRepository`.
- **`Contracts/QueueContracts.cs`**: API ve Worker arasındaki tüm immutable `record` mesaj sözleşmeleri.
- **`Utility/`**: `JwtHelper`, `PasswordHasher` & `LegacyPasswordHasher`, `PasswordPolicy`, `RefreshTokenHasher`, `AiStoryGenerator`, `EmailService`, `ReadingLevelRanges`, `RateLimitPolicies` ve strongly-typed Options sınıfları (`*Settings`).

---

## 7. Güvenlik, Dayanıklılık ve Deployment

- **Kimlik Doğrulama:** Symmetric HMAC JWT (`SecretKey` ≥ 32 bayt zorunlu), `ClockSkew = 30s`, hash'lenmiş refresh token rotasyonu (`RefreshTokenHasher`) ve Google OAuth2 ID Token doğrulaması (`Google.Apis.Auth`).
- **Rate Limiting (`Program.cs`):** İstemci IP bazlı sabit pencere (Fixed Window) sınırlayıcıları:
  - `SensitiveAuthentication` (`register`, `forgot-password`, `reset-password`): **10 istek / 30 dk**
  - `Login` (`login`, `google-login`): **20 istek / 30 dk**
  - `RefreshToken` (`refresh`): **60 istek / 5 dk**
  - `AiGeneration` (`get-word-chain`): **10 istek / 1 dk**
- **İstek & Ağ Koruması:** Kestrel `MaxRequestBodySize = 1 MB`, JSON `MaxDepth = 32`, `AllowedHosts` ve `Cors:AllowedOrigins` kısıtlaması, reverse proxy arkasında `UseForwardedHeaders()` (`ForwardLimit = 1`), production ortamında HSTS + HTTPS yönlendirmesi.
- **Docker Compose İzolasyonu (`Backend/compose.yaml`):**
  - PostgreSQL (`db`) dış ağa port yayınlamaz; yalnızca Docker iç ağından erişilir.
  - API yalnızca host loopback'te (`127.0.0.1:8080`) dinler; dış trafik host Nginx üzerinden TLS sonlandırmasıyla gelir.
  - RabbitMQ yönetim arayüzü yalnızca `127.0.0.1:15672` üzerinden erişilebilirdir.
- **Yapılandırma Ayrımı:**
  - `appsettings.json` / `appsettings.Development.json`: Güvenlik hassasiyeti olmayan uygulama ayarları (AI modeli/prompt'u, SMTP host/port/gönderici adı, CORS, JWT süreleri, Google ClientId'ler, RabbitMQ concurrency/prefetch).
  - `.env` (Git dışı, `.env.example` şablonlu): Yalnızca gizli kimlik bilgileri ve ortam sırları (`POSTGRES_PASSWORD`, `ConnectionStrings__DefaultConnection`, `Jwt__SecretKey`, `AI__ApiKey`, `Email__Address`, `Email__Password`).

---

## 8. Mimari Karar Kayıtları (ADR)

- **ADR-01 — AI Hikâye Üretimi, E-posta ve İlerleme Yazımlarının RabbitMQ + `Backend.Worker` ile Ayrılması:** OpenAI API ve SMTP çağrıları harici ağ gecikmelerine açıktır. Bu işlemlerin MassTransit + RabbitMQ kuyruklarına alınması API yanıt sürelerini sabit tutar, geçici harici hatalarda kademeli retry sağlar ve eşzamanlı yükü `PrefetchCount` / `ConcurrentMessageLimit` ile kontrol altına alır.
- **ADR-02 — `Backend.Shared` ile Ortak Veri ve Kontrat Katmanı:** API ve Worker'ın aynı EF Core `AppDbContext`, repository ve `QueueContracts` tanımlarını paylaşması; şema veya mesaj kontratı uyumsuzluklarını derleme zamanında yakalar ve kod tekrarını önler.
- **ADR-03 — Asenkron Hikâye Takibinde Çift Kanal (SignalR + Polling):** Mobil istemciler arka plana geçtiğinde WebSocket bağlantısı kesilebildiğinden, `StoryGenerationCompleted` SignalR bildirimine ek olarak `GET /api/WordChain/jobs/{jobId}` uç noktasıyla durum sorgulama (polling) desteklenir; böylece hikâye sonucu hiçbir platformda kaybolmaz.
- **ADR-04 — Sırların `.env`, Genel Ayarların `appsettings.json` İçinde Tutulması:** Hassas anahtarların kod deposuna girmesini önlemek için `appsettings.json` içindeki tüm sır alanları boş bırakılır ve production ortamında yalnızca Docker Compose `.env` üzerinden ortam değişkeni olarak enjekte edilir.
