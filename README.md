# Vocardo

> 🌐 English | [Türkçe](README.tr.md)

**Vocardo** is an English vocabulary learning application with daily word study, spaced practice, reading exercises, a CEFR-based word library, Wordle, and AI-generated Word Chain stories.

## App Preview

### Interactive Flows

<table>
  <tr>
    <td align="center" width="33%">
      <strong>Onboarding</strong><br /><br />
      <img src="docs/media/onboarding.gif" alt="Vocardo Onboarding Flow" width="240" /><br />
      <sub>4-step setup: CEFR level, daily goal &amp; theme</sub>
    </td>
    <td align="center" width="33%">
      <strong>Daily Flashcards</strong><br /><br />
      <img src="docs/media/daily-cards.gif" alt="Vocardo Daily Flashcards" width="240" /><br />
      <sub>Swipe right/left with audio &amp; example sentences</sub>
    </td>
    <td align="center" width="33%">
      <strong>Reading Practice</strong><br /><br />
      <img src="docs/media/reading-practice.gif" alt="Vocardo Reading Practice" width="240" /><br />
      <sub>Tap-to-reveal Turkish translations &amp; difficulty rating</sub>
    </td>
  </tr>
</table>

### Key Screens

<table>
  <tr>
    <td align="center" width="33%">
      <strong>Sign In</strong><br /><br />
      <img src="docs/media/login.png" alt="Vocardo Sign In Screen" width="240" /><br />
      <sub>Username/password &amp; Google Sign-In</sub>
    </td>
    <td align="center" width="33%">
      <strong>CEFR Word Library</strong><br /><br />
      <img src="docs/media/library-words.png" alt="Vocardo CEFR Word Library" width="240" /><br />
      <sub>5,300+ curated words across A1–C1 levels</sub>
    </td>
    <td align="center" width="33%">
      <strong>Sentence Archive</strong><br /><br />
      <img src="docs/media/library-sentences.png" alt="Vocardo Sentence Archive" width="240" /><br />
      <sub>473,000+ English–Turkish example sentences with audio</sub>
    </td>
  </tr>
</table>

## Main Components

| Component | Path | Description |
| :--- | :--- | :--- |
| **API** | `Backend/Backend` | ASP.NET Core (.NET 10) REST API & SignalR hub (`NotificationHub`) with JWT/Google auth, PostgreSQL (EF Core), and MassTransit + RabbitMQ. |
| **Worker** | `Backend/Backend.Worker` | Background worker consuming RabbitMQ queues (AI story generation, daily word & practice progress persistence, password reset emails). |
| **Shared** | `Backend/Backend.Shared` | Shared `DbContext`, EF Core migrations, models, DTOs, repositories, and message contracts. |
| **Tests** | `Backend/Backend.Tests` | Backend test suite. |
| **Frontend** | `Frontend` | Expo / React Native (TypeScript, Expo Router) app targeting Android, iOS, and Web. |

> For detailed backend architecture diagrams (Mermaid flowcharts & sequence diagrams), database schema, RabbitMQ queues, security policies, and ADRs, see [`docs/Architecture.md`](docs/Architecture.md).

## How to Run

### 1. Backend (Docker Compose — Recommended)

Starts PostgreSQL, RabbitMQ, the API (`http://127.0.0.1:8080`), and the background worker:

```bash
cd Backend
cp .env.example .env
# Edit .env with your PostgreSQL password, Jwt__SecretKey, AI__ApiKey, and Email credentials
docker compose up -d --build
```

> For database dump restore and Nginx reverse-proxy setup, see [`Backend/DOCKER.md`](Backend/DOCKER.md).

### 2. Backend (Local .NET Development)

Requires .NET 10 SDK, PostgreSQL, and RabbitMQ running locally (`Host=localhost` in `Backend/.env`):

```bash
cd Backend
dotnet run --project Backend          # API at http://localhost:5284
dotnet run --project Backend.Worker   # Background worker
```

### 3. Frontend (Expo)

```bash
cd Frontend
cp .env.example .env
# Set EXPO_PUBLIC_API_BASE_URL (e.g. http://localhost:5284 or http://127.0.0.1:8080)
npm install
npm start        # Expo Dev Server (use `npm run android`, `npm run ios`, or `npm run web`)
```

## API Documentation (Swagger)

In development mode, interactive API documentation is available via Swagger UI:

- **Swagger UI:** `http://localhost:5284/swagger`
- **OpenAPI JSON:** `http://localhost:5284/openapi/v1.json`

Use the **Authorize** button in Swagger UI with a JWT token from `POST /api/User/login` to test protected endpoints.
