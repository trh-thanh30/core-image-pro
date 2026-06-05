# Private AI Gallery

Local AI-powered gallery — CLIP embeddings, OCR, semantic search, duplicate detection.  
Built with pnpm workspace · Turborepo · Vite + React · Python FastAPI.

## Prerequisites

| Tool | Version | Install |
|------|---------|---------|
| Node.js | ≥ 20 | [nodejs.org](https://nodejs.org) |
| pnpm | ≥ 9 | `npm i -g pnpm` |
| Python | ≥ 3.11 | [python.org](https://python.org) |
| Docker | any | [docker.com](https://docker.com) |
| tmux *(optional)* | any | `apt install tmux` |

## Quick Start

```bash
# 1. Install JS dependencies
pnpm install

# 2. Create Python virtualenv + install deps
cd apps/api
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cd ../..

# 3. (Optional) CLIP/AI embeddings
apps/api/.venv/bin/pip install -r apps/api/requirements-clip.txt

# 4. Start everything (DB + API + Web)
./dev.sh
# — or via npm —
pnpm start
```

Open **http://localhost:5173** (Web) and **http://localhost:8000/docs** (API Swagger).

---

## Service Scripts

### `dev.sh` — Main launcher

```bash
./dev.sh          # Start all (DB → API → Web) via tmux
./dev.sh db       # Start PostgreSQL container only
./dev.sh api      # Start FastAPI on :8000
./dev.sh web      # Start Vite dev server on :5173
./dev.sh expose   # Expose Web/API through ngrok
./dev.sh stop     # Stop Docker containers
./dev.sh logs     # Tail DB logs
./dev.sh help     # Show help
```

> **Note:** When `tmux` is installed, `./dev.sh` opens a tmux session with 3 windows (api · web · db-logs). Attach with: `tmux attach -t private-ai-gallery`

### `pnpm` scripts (from repo root)

```bash
pnpm run db        # Start PostgreSQL
pnpm run db:stop   # Stop PostgreSQL
pnpm run db:logs   # Tail DB logs
pnpm run api       # Start FastAPI
pnpm run web       # Start Vite
pnpm expose        # Expose through ngrok
pnpm start         # Start all via dev.sh
```

### Expose qua ngrok

Expose frontend Vite `:5173`; frontend proxy `/api` về backend `:8000`, nên một URL ngrok dùng được cả web và API.

```bash
# Terminal 1: chạy app local
pnpm start

# Terminal 2: tunnel public
pnpm expose
```

`pnpm expose` đọc `NGROK_AUTHTOKEN` từ `.env.local`, `.env` hoặc `apps/api/.env`. Chỉ cần thêm một lần:

```env
NGROK_AUTHTOKEN=token-trong-ngrok-dashboard
```

Đóng terminal `pnpm expose` là URL public dừng ngay. Không expose lâu dài nếu chưa có auth trong app, vì ai có URL cũng có thể upload, xem ảnh, chạy AI task và xóa dữ liệu qua UI/API.

### Manual (no script)

```bash
# DB
docker compose up -d postgres

# API
cd apps/api && source .env   # cp .env.example .env if missing
.venv/bin/python -m uvicorn private_ai_gallery_api.main:app --reload --host 0.0.0.0 --port 8000

# Web
cd apps/web && pnpm dev
```

---

## Architecture

```
.
├── apps/
│   ├── api/          FastAPI + SQLAlchemy (Python 3.11+)
│   │   ├── private_ai_gallery_api/
│   │   │   ├── controllers/  REST endpoints
│   │   │   ├── services/     CLIP · OCR · Search · Duplicate
│   │   │   ├── repositories/ DB access layer
│   │   │   └── models/       SQLAlchemy models
│   │   └── .venv/            Python virtualenv
│   └── web/          Vite + React 19 + shadcn/ui (TypeScript)
├── packages/
│   ├── ai/           Shared AI types
│   ├── db/           Shared DB types
│   └── types/        Shared TypeScript types
├── docker-compose.yml  PostgreSQL 17
└── dev.sh              Dev launcher script
```

## Environment Variables (API)

Copy `apps/api/.env.example` → `apps/api/.env`:

```env
DATABASE_URL=postgresql+psycopg://gallery:gallery@localhost:5432/private_ai_gallery
IMAGE_STORAGE_DIR=.data
CLIP_MODEL_ID=openai/clip-vit-base-patch32
```
