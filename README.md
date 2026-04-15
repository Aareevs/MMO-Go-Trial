# Snake.io-Go

<div align="center">

Fast, lightweight multiplayer arena prototype built with React + Canvas on the frontend and WebSocket game loops on the backend.

![TypeScript](https://img.shields.io/badge/Frontend-TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/UI-React-61DAFB?style=for-the-badge&logo=react&logoColor=111827)
![Go](https://img.shields.io/badge/Backend-Go-00ADD8?style=for-the-badge&logo=go&logoColor=white)
![WebSockets](https://img.shields.io/badge/Realtime-WebSockets-111827?style=for-the-badge)
![PostgreSQL](https://img.shields.io/badge/DB-PostgreSQL-336791?style=for-the-badge&logo=postgresql&logoColor=white)

</div>

## What This Project Is

Snake.io-Go is a realtime multiplayer playground where players join a shared 2D arena, move via keyboard input, and receive frequent world state updates.

The repository currently includes:

- A **Node.js + Express + WS** server used by default for local development.
- A **Go + Gorilla WebSocket** backend in `backend/` that mirrors the core realtime architecture and includes PostgreSQL wiring.
- A **React + Canvas** frontend that handles movement input, connection state, rendering, and invite sharing.

## Features

- Realtime multiplayer over WebSockets.
- 30 FPS server state broadcast loop.
- 60 FPS client input polling and rendering.
- Client-side movement prediction for snappier feel.
- Join/leave state handling.
- Shareable invite link in UI.
- Postgres bootstrap for user table (Go backend path).

## Architecture

```mermaid
flowchart LR
   A[React UI\nApp + GameCanvas] -->|Keyboard input| B[WebSocket /ws]
   B --> C{Server Loop}
   C -->|state_update @ 30fps| A
   C -->|player_joined / player_left| A
   D[PostgreSQL\nusers table] --> E[Go backend db.InitDB]
```

### Runtime Paths

| Path | Purpose | Port | Status |
|---|---|---:|---|
| Root `server.ts` | Full local app runtime (frontend + WS) | `3000` | Primary / default |
| `backend/main.go` | Go realtime server + DB bootstrap | `8080` | Secondary backend implementation |

## Quick Start (Default: Node Runtime)

### 1) Prerequisites

- Node.js 20+
- npm 10+

### 2) Install Dependencies

```bash
npm install
```

### 3) Run Development Server

```bash
npm run dev
```

Open: `http://localhost:3000`

### 4) Build Frontend Assets

```bash
npm run build
```

## Go Backend Setup (Optional)

Use this path if you want to work on the Go WebSocket hub and DB layer.

### Prerequisites

- Go 1.21+
- PostgreSQL 16+ (optional, but recommended)

### Run Backend

```bash
cd backend
go mod tidy
go run .
```

Backend listens on: `:8080` (WebSocket endpoint: `/ws`)

### Database Environment

`backend/main.go` reads `DATABASE_URL`.

If not set, it falls back to:

```text
postgres://user:password@localhost:5432/mmo?sslmode=disable
```

When DB is reachable, it auto-creates:

```sql
CREATE TABLE IF NOT EXISTS users (
   id SERIAL PRIMARY KEY,
   username VARCHAR(50) UNIQUE NOT NULL,
   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

## Environment Variables

| Variable | Used By | Default | Notes |
|---|---|---|---|
| `PORT` | `server.ts` | `3000` | Node runtime port |
| `NODE_ENV` | `server.ts` | development | Serves `dist/` when set to `production` |
| `VITE_PUBLIC_HOST` | frontend | `192.168.20.40` | Used to build invite link displayed in UI |
| `VITE_WS_URL` | frontend | auto-derived | If set, must be a full WS URL |
| `DATABASE_URL` | Go backend | fallback DSN | Postgres connection string |

## WebSocket Message Protocol

### Client -> Server

```json
{ "type": "move", "dx": 5, "dy": 0 }
```

### Server -> Client

```json
{ "type": "player_joined", "id": "player123" }
```

```json
{ "type": "player_left", "id": "player123" }
```

```json
{
   "type": "state_update",
   "players": {
      "player123": {
         "id": "player123",
         "username": "player123",
         "pos": { "x": 420, "y": 305 },
         "color": "#3b82f6"
      }
   }
}
```

## Controls

- Move: `W A S D` or Arrow keys

## Project Structure

```text
.
├── backend/
│   ├── db/            # PostgreSQL bootstrap and user queries
│   ├── game/          # Realtime state model + tick loop
│   ├── ws/            # Hub/client websocket logic
│   └── main.go        # Go server entrypoint (:8080)
├── src/
│   ├── components/
│   │   └── GameCanvas.tsx  # Canvas renderer + input/network loop
│   ├── App.tsx             # Join flow + invite UI
│   └── main.tsx            # React entrypoint
├── server.ts         # Node runtime (Express + Vite middleware + WS)
└── vite.config.ts
```

## Known Notes

- Root development flow currently targets the Node server in `server.ts`.
- Go backend is present and functional, but not wired as the default root runtime command.
- `VITE_WS_URL` overrides dynamic username query behavior unless your URL includes `?id=...`.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start Node runtime (`server.ts`) |
| `npm run build` | Build frontend assets with Vite |
| `npm run preview` | Preview built frontend |
| `npm run lint` | Type-check TypeScript (`tsc --noEmit`) |
| `npm run clean` | Remove `dist/` |

## Contributing

1. Create a feature branch.
2. Keep protocol changes backward compatible when possible.
3. Run type checks and verify realtime behavior with 2+ browser tabs.
4. Open a PR with a short test plan.

## License

This project currently has no explicit license file. Add one before public distribution.
