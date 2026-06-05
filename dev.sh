#!/usr/bin/env bash
# =============================================================
# dev.sh — One-shot development environment launcher
# Usage:
#   ./dev.sh          → start all services (db + api + web)
#   ./dev.sh db       → start only PostgreSQL
#   ./dev.sh api      → start only FastAPI (assumes DB is up)
#   ./dev.sh web      → start only Vite dev server
#   ./dev.sh stop     → stop all Docker containers
#   ./dev.sh logs     → tail API + DB logs
#   ./dev.sh expose   → expose the web app through ngrok
# =============================================================
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
API_DIR="$REPO_ROOT/apps/api"
WEB_DIR="$REPO_ROOT/apps/web"

# ── Colors ────────────────────────────────────────────────────
GREEN="\033[0;32m"; YELLOW="\033[1;33m"; CYAN="\033[0;36m"
RED="\033[0;31m"; BOLD="\033[1m"; RESET="\033[0m"

log()  { echo -e "${CYAN}[dev]${RESET} $*"; }
ok()   { echo -e "${GREEN}[ok ]${RESET} $*"; }
warn() { echo -e "${YELLOW}[!  ]${RESET} $*"; }
err()  { echo -e "${RED}[err]${RESET} $*"; exit 1; }

load_env_file() {
  local env_file="$1"
  [[ -f "$env_file" ]] || return 0

  local line key value
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    [[ "$line" =~ ^[[:space:]]*$ ]] && continue
    [[ "$line" =~ ^[[:space:]]*# ]] && continue
    [[ "$line" == *"="* ]] || continue

    key="${line%%=*}"
    value="${line#*=}"
    key="${key#"${key%%[![:space:]]*}"}"
    key="${key%"${key##*[![:space:]]}"}"
    value="${value#"${value%%[![:space:]]*}"}"
    value="${value%"${value##*[![:space:]]}"}"

    if [[ "$value" == \"*\" && "$value" == *\" ]]; then
      value="${value:1:${#value}-2}"
    elif [[ "$value" == \'*\' && "$value" == *\' ]]; then
      value="${value:1:${#value}-2}"
    fi

    if [[ "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]]; then
      export "$key=$value"
    fi
  done < "$env_file"
}

# ── Dependency checks ─────────────────────────────────────────
check_deps() {
  command -v docker   >/dev/null 2>&1 || err "docker is not installed"
  command -v pnpm     >/dev/null 2>&1 || err "pnpm is not installed"
  [[ -f "$API_DIR/.venv/bin/uvicorn" ]] || err "Python venv not found. Run: cd apps/api && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt"
}

# ── DB: Start PostgreSQL via Docker Compose ───────────────────
start_db() {
  log "Starting PostgreSQL container..."
  docker compose -f "$REPO_ROOT/docker-compose.yml" up -d postgres

  log "Waiting for PostgreSQL to be healthy..."
  local retries=20
  while [[ $retries -gt 0 ]]; do
    if docker compose -f "$REPO_ROOT/docker-compose.yml" exec -T postgres \
        pg_isready -U gallery -d private_ai_gallery >/dev/null 2>&1; then
      ok "PostgreSQL is ready at localhost:5432"
      return 0
    fi
    retries=$((retries - 1))
    sleep 2
  done
  err "PostgreSQL did not become healthy in time"
}

# ── API: FastAPI via uvicorn ──────────────────────────────────
start_api() {
  log "Starting FastAPI API on :8000..."
  [[ -f "$API_DIR/.env" ]] || {
    warn ".env not found — copying from .env.example"
    cp "$API_DIR/.env.example" "$API_DIR/.env"
  }
  cd "$API_DIR"
  load_env_file "$API_DIR/.env"
  exec .venv/bin/python -m uvicorn private_ai_gallery_api.main:app \
    --reload \
    --host 0.0.0.0 \
    --port 8000
}

# ── WEB: Vite dev server ──────────────────────────────────────
start_web() {
  log "Starting Vite dev server on :5173..."
  cd "$WEB_DIR"
  exec pnpm run dev
}

# ── Stop all containers ───────────────────────────────────────
stop_all() {
  log "Stopping Docker containers..."
  docker compose -f "$REPO_ROOT/docker-compose.yml" down
  ok "All containers stopped."
}

# ── Logs ─────────────────────────────────────────────────────
show_logs() {
  docker compose -f "$REPO_ROOT/docker-compose.yml" logs -f
}

# ── ngrok: Expose Vite web server ─────────────────────────────
start_expose() {
  local service="${1:-}"
  local ngrok_bin="$REPO_ROOT/tools/ngrok/ngrok"
  [[ -x "$ngrok_bin" ]] || err "ngrok binary not found. Expected: $ngrok_bin"

  load_env_file "$REPO_ROOT/.env"
  load_env_file "$REPO_ROOT/.env.local"
  load_env_file "$API_DIR/.env"

  local port="${NGROK_PORT:-}"
  if [[ -z "$port" ]]; then
    if [[ "$service" == "api" ]]; then
      port=8000
    else
      port=5173
    fi
  fi
  local url="${NGROK_URL:-}"

  [[ -n "${NGROK_AUTHTOKEN:-}" ]] || err "NGROK_AUTHTOKEN is required. Add it to .env.local or apps/api/.env, then run: pnpm expose"

  echo ""
  ok "Starting ngrok tunnel for http://localhost:$port"
  echo -e "  ${CYAN}→ Target:${RESET} http://localhost:$port"
  echo -e "  ${YELLOW}Keep this terminal open; closing it stops the public URL.${RESET}"
  echo ""

  local args=(http "http://localhost:$port" --authtoken "$NGROK_AUTHTOKEN" --log stdout)
  if [[ -n "$url" ]]; then
    args+=(--url "$url")
  fi

  "$ngrok_bin" "${args[@]}"
}

# ── Help ─────────────────────────────────────────────────────
show_help() {
  echo -e "\n${BOLD}Private AI Gallery — Dev Launcher${RESET}"
  echo -e "────────────────────────────────────"
  echo -e "  ${GREEN}./dev.sh${RESET}         Start all services (db + api + web)"
  echo -e "  ${GREEN}./dev.sh db${RESET}      Start PostgreSQL only"
  echo -e "  ${GREEN}./dev.sh api${RESET}     Start FastAPI only (port 8000)"
  echo -e "  ${GREEN}./dev.sh web${RESET}     Start Vite dev server only (port 5173)"
  echo -e "  ${GREEN}./dev.sh stop${RESET}    Stop all Docker containers"
  echo -e "  ${GREEN}./dev.sh logs${RESET}    Tail Docker logs"
  echo -e "  ${GREEN}./dev.sh expose [api|web]${RESET} Expose specific service through ngrok (default: web)"
  echo -e "  ${GREEN}./dev.sh help${RESET}    Show this help\n"
}

# ── All services: open 3 terminals via tmux (fallback: background) ───
start_all() {
  check_deps
  start_db

  if command -v tmux >/dev/null 2>&1; then
    SESSION="private-ai-gallery"
    tmux kill-session -t "$SESSION" 2>/dev/null || true
    tmux new-session -d -s "$SESSION" -x 220 -y 50

    # Pane 0: API
    tmux rename-window -t "$SESSION:0" "api"
    tmux send-keys -t "$SESSION:0" "cd '$REPO_ROOT' && ./dev.sh api" Enter

    # Pane 1: Web
    tmux new-window -t "$SESSION" -n "web"
    tmux send-keys -t "$SESSION:1" "cd '$REPO_ROOT' && ./dev.sh web" Enter

    # Pane 2: Logs
    tmux new-window -t "$SESSION" -n "db-logs"
    tmux send-keys -t "$SESSION:2" "cd '$REPO_ROOT' && ./dev.sh logs" Enter

    # Select API window
    tmux select-window -t "$SESSION:0"

    echo ""
    ok "All services started in tmux session '${SESSION}'"
    echo -e "  ${CYAN}→ Attach:${RESET}  tmux attach -t $SESSION"
    echo -e "  ${CYAN}→ Web:    ${RESET}  http://localhost:5173"
    echo -e "  ${CYAN}→ API:    ${RESET}  http://localhost:8000"
    echo -e "  ${CYAN}→ Docs:   ${RESET}  http://localhost:8000/docs"
    echo ""
    tmux attach -t "$SESSION"
  else
    warn "tmux not found — starting API + Web in background"
    (cd "$REPO_ROOT" && ./dev.sh api) &
    (cd "$REPO_ROOT" && ./dev.sh web) &
    wait
  fi
}

# ── Main dispatch ─────────────────────────────────────────────
CMD="${1:-all}"
case "$CMD" in
  all)  start_all ;;
  db)   check_deps; start_db ;;
  api)  check_deps; start_api ;;
  web)  check_deps; start_web ;;
  stop) stop_all ;;
  logs) show_logs ;;
  expose) start_expose "${2:-}" ;;
  help|--help|-h) show_help ;;
  *) warn "Unknown command: $CMD"; show_help; exit 1 ;;
esac
