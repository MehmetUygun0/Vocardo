# Vocardo

> 🌐 [English](README.md) | Türkçe

**Vocardo**, günlük kelime çalışması, pratik ve okuma egzersizleri, CEFR tabanlı kelime kütüphanesi, Wordle ve yapay zekâ destekli Word Chain hikâyeleri sunan bir İngilizce kelime öğrenme uygulamasıdır.

## Ana Bileşenler

| Bileşen | Dizin | Açıklama |
| :--- | :--- | :--- |
| **API** | `Backend/Backend` | JWT ve Google ile giriş, PostgreSQL (EF Core), MassTransit + RabbitMQ ve SignalR (`NotificationHub`) içeren ASP.NET Core (.NET 10) REST API. |
| **Worker** | `Backend/Backend.Worker` | RabbitMQ kuyruklarını işleyen arka plan servisi (yapay zekâ hikâye üretimi, günlük kelime/pratik ilerleme kaydı, şifre sıfırlama e-postaları). |
| **Shared** | `Backend/Backend.Shared` | Ortak `DbContext`, EF Core migration'ları, modeller, DTO'lar, repository'ler ve mesaj sözleşmeleri. |
| **Tests** | `Backend/Backend.Tests` | Backend test projesi. |
| **Frontend** | `Frontend` | Android, iOS ve Web destekli Expo / React Native (TypeScript, Expo Router) istemci uygulaması. |

## Nasıl Çalıştırılır?

### 1. Backend (Docker Compose — Önerilen)

PostgreSQL, RabbitMQ, API (`http://127.0.0.1:8080`) ve Worker servislerini birlikte başlatır:

```bash
cd Backend
cp .env.example .env
# .env dosyasında PostgreSQL şifresi, Jwt__SecretKey, AI__ApiKey ve Email bilgilerini doldurun
docker compose up -d --build
```

> Veritabanı yedeği yükleme (restore) ve Nginx reverse-proxy ayarları için [`Backend/DOCKER.md`](Backend/DOCKER.md) dosyasına bakın.

### 2. Backend (Yerel .NET Geliştirme)

Yerelde .NET 10 SDK, PostgreSQL ve RabbitMQ kurulu olmalıdır (`Backend/.env` içinde `Host=localhost` kullanın):

```bash
cd Backend
dotnet run --project Backend          # API: http://localhost:5284
dotnet run --project Backend.Worker   # Arka plan worker servisi
```

### 3. Frontend (Expo)

```bash
cd Frontend
cp .env.example .env
# EXPO_PUBLIC_API_BASE_URL değerini ayarlayın (örn. http://localhost:5284 veya http://127.0.0.1:8080)
npm install
npm start        # Expo Dev Server (`npm run android`, `npm run ios` veya `npm run web`)
```

## API Dokümantasyonu (Swagger)

Geliştirme ortamında tüm API uç noktalarını incelemek ve test etmek için Swagger UI kullanılabilir:

- **Swagger UI:** `http://localhost:5284/swagger`
- **OpenAPI JSON:** `http://localhost:5284/openapi/v1.json`

Yetkilendirme gerektiren uç noktaları test etmek için `POST /api/User/login` ile aldığınız JWT token'ı Swagger UI'daki **Authorize** butonuna girebilirsiniz.
