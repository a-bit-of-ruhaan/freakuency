# Freakuency

A modern music library and streaming application that bridges the gap between commercial catalogs and open-source audio. Freakuency integrates with Spotify for discovery, MusicBrainz for metadata, and the Internet Archive for streaming Creative Commons-licensed audio.

## 🏗 Architecture

- **Frontend**: Next.js 15, React 19, Tailwind CSS, Framer Motion, and Zustand for state management.
- **Backend**: Node.js Express server with TypeScript.
- **Database**: SQLite (via Prisma ORM) for persistence.
- **Cache**: Redis for catalog discovery caching.
- **External Integrations**: Spotify Web API, MusicBrainz API, and Internet Archive (Advanced Search & Metadata APIs).

## 🚀 Getting Started

### Prerequisites

- Node.js (v20 or later)
- npm or yarn
- Docker (optional, for Redis and simplified deployment)
- A Spotify Developer Application (for Client ID/Secret)

### 🔧 Environment Setup

#### Backend (`backend/.env`)
Create a `.env` file in the `backend` directory:

```env
PORT=4000
DATABASE_URL="file:./dev.db"
TOKEN_ENCRYPTION_KEY="your-64-char-hex-key"
FRONTEND_URL="http://localhost:3000"

# Spotify Credentials
SPOTIFY_CLIENT_ID="your_id"
SPOTIFY_CLIENT_SECRET="your_secret"
SPOTIFY_REDIRECT_URI="http://localhost:4000/api/auth/spotify/callback"

# Optional
REDIS_URL="redis://localhost:6379"
LICENSED_MEDIA_DIR="./media"
MUSICBRAINZ_USER_AGENT="Freakuency/1.0 (contact@example.com)"
ARCHIVE_USER_AGENT="Freakuency/1.0 (contact@example.com)"
SESSION_COOKIE_NAME="freakuency_session"
```

*Note: `TOKEN_ENCRYPTION_KEY` must be a 32-byte key encoded as 64 hexadecimal characters. User Agent strings are recommended for identification with external APIs.*

#### Frontend (`frontend/.env.local`)
```env
NEXT_PUBLIC_API_URL="http://localhost:4000"
```

### 📦 Installation

1. **Install dependencies**:
   ```bash
   # Backend
   cd backend && npm install
   
   # Frontend
   cd ../frontend && npm install
   ```

2. **Database Initialization**:
   ```bash
   cd backend
   npm run db:generate
   npm run db:migrate
   ```

### 🏃 Running Locally

#### Using Docker (Recommended for Redis)
```bash
docker-compose up -d redis
```

#### Start Development Servers

**Backend**:
```bash
cd backend
npm run dev
```

**Frontend**:
```bash
cd frontend
npm run dev
```

The app will be available at `http://localhost:3000`.

## 🛠 Available Scripts

### Backend
- `npm run dev`: Start development server with `tsx` watch.
- `npm run build`: Compile TypeScript to `dist/`.
- `npm run start`: Run the compiled production server.
- `npm run test`: Run the test suite.
- `npm run db:studio`: Open Prisma Studio to explore the database.

### Frontend
- `npm run dev`: Start Next.js in development mode.
- `npm run build`: Build the production application.
- `npm run start`: Start the production application.
- `npm run lint`: Run ESLint checks.

## 🛡 Security & Licensing

- **Token Security**: OAuth tokens are stored encrypted using AES-256-GCM.
- **Audio Rights**: The application verifies Creative Commons licenses (BY, BY-SA, CC0, etc.) before allowing streams from the Internet Archive.
- **CSRF Protection**: Backend enforces origin checks for mutation requests.
