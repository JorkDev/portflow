#!/usr/bin/env bash

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_DIR="$ROOT/.run"

cd "$ROOT"

mkdir -p "$RUN_DIR"

source "$ROOT/.env"

case "$COMPOSE_PROJECT_NAME" in
  coder-portflow-*) ;;
  *)
    echo "Invalid Compose project name. Aborting."
    exit 1
    ;;
esac

compose() {
    docker compose \
        --env-file "$ROOT/.env" \
        -p "$COMPOSE_PROJECT_NAME" \
        "$@"
}

prepare_database() {
    echo "[DATABASE] Preparing PostgreSQL..."

    compose up -d --wait db

    local container
    local ip

    container="$(compose ps -q db)"

    if [ -z "$container" ]; then
        echo "Database container not found."
        return 1
    fi

    ip="$(docker inspect -f \
        '{{with index .NetworkSettings.Networks "bridge"}}{{.IPAddress}}{{end}}' \
        "$container")"

    if [ -z "$ip" ]; then
        docker network connect bridge "$container"

        ip="$(docker inspect -f \
            '{{with index .NetworkSettings.Networks "bridge"}}{{.IPAddress}}{{end}}' \
            "$container")"
    fi

    python3 - "$ROOT/.env" "$ip" <<'PY'
from pathlib import Path
import socket
import sys

path = Path(sys.argv[1])
host = sys.argv[2]

with socket.create_connection((host, 5432), timeout=5):
    print(f"[DATABASE] Connected to {host}:5432")

lines = [
    line for line in path.read_text().splitlines()
    if not line.startswith("POSTGRES_HOST=")
]

lines.append(f"POSTGRES_HOST={host}")

path.write_text("\n".join(lines) + "\n")
PY

    (
        cd "$ROOT/backend"
        .venv/bin/alembic upgrade head
    )
}

native_process() {
    python3 - "$@" <<'PY'
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

action = sys.argv[1]
workdir = Path(sys.argv[2]).resolve()
pidfile = Path(sys.argv[3])
logfile = Path(sys.argv[4])
command = sys.argv[5:]


def process_start(pid):
    try:
        stat = Path(f"/proc/{pid}/stat").read_text()
        return stat.rsplit(")", 1)[1].split()[19]
    except (OSError, IndexError):
        return None


def owned_pid():
    try:
        pid_text, start = pidfile.read_text().split()
        pid = int(pid_text)

        if process_start(pid) != start:
            return None

        if Path(f"/proc/{pid}/cwd").resolve() != workdir:
            return None

        if os.getpgid(pid) != pid:
            return None

        return pid

    except (OSError, ValueError):
        return None


pid = owned_pid()

if action == "status":
    sys.exit(0 if pid else 1)

if action == "start":
    if pid:
        print(f"Already running: PID {pid}")
        sys.exit(0)

    with logfile.open("ab") as output:
        process = subprocess.Popen(
            command,
            cwd=workdir,
            stdin=subprocess.DEVNULL,
            stdout=output,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )

    start = process_start(process.pid)

    if start is None:
        raise RuntimeError("Application exited during startup.")

    pidfile.write_text(f"{process.pid} {start}\n")

    print(f"Started PID {process.pid}")

elif action == "stop":
    if not pid:
        pidfile.unlink(missing_ok=True)
        sys.exit(0)

    os.killpg(pid, signal.SIGTERM)

    for _ in range(50):
        if owned_pid() is None:
            pidfile.unlink(missing_ok=True)
            sys.exit(0)

        time.sleep(0.1)

    print(f"Process {pid} is still stopping.")
    sys.exit(1)
PY
}

session_name() {
    echo "${COMPOSE_PROJECT_NAME}-$1"
}

tmux_running() {
    command -v tmux >/dev/null 2>&1 &&
        tmux has-session -t "=$(session_name "$1")" 2>/dev/null
}

native_running() {
    native_process status \
        "$ROOT/$1" \
        "$RUN_DIR/$1.pid" \
        "$RUN_DIR/$1.log"
}

start_app() {
    local name="$1"
    local port="$2"

    shift 2

    if tmux_running "$name" || native_running "$name"; then
        echo "[$name] Already running"
        return
    fi

    if ss -ltnH "sport = :$port" | grep -q .; then
        echo "[$name] Port $port is already in use."
        echo "Stop the manually started application first."
        return 1
    fi

    echo "[$name] Starting on port $port"

    if command -v tmux >/dev/null 2>&1; then
        local command_line
        local log_path

        printf -v command_line '%q ' "$@"
        printf -v log_path '%q' "$RUN_DIR/$name.log"

        tmux new-session \
            -d \
            -s "$(session_name "$name")" \
            -c "$ROOT/$name" \
            "exec $command_line >>$log_path 2>&1"
    else
        native_process start \
            "$ROOT/$name" \
            "$RUN_DIR/$name.pid" \
            "$RUN_DIR/$name.log" \
            "$@"
    fi
}

stop_app() {
    local name="$1"

    echo "[$name] Stopping..."

    if tmux_running "$name"; then
        tmux kill-session -t "=$(session_name "$name")"
    fi

    native_process stop \
        "$ROOT/$name" \
        "$RUN_DIR/$name.pid" \
        "$RUN_DIR/$name.log"
}

start_all() {
    prepare_database

    start_app backend 8010 \
        "$ROOT/backend/.venv/bin/python" \
        -m uvicorn app.main:app \
        --host 0.0.0.0 \
        --port 8010 \
        --reload

    start_app frontend 3010 \
        node "$ROOT/frontend/node_modules/next/dist/bin/next" \
        dev \
        --hostname 0.0.0.0 \
        --port 3010

    echo
    echo "PortFlow startup completed."
    echo "Frontend: https://3010--main--dev--jorkdev-projects.devjork.com"
    echo "Backend:  https://8010--main--dev--jorkdev-projects.devjork.com/docs"
}

show_status() {
    echo "===== PostgreSQL ====="
    compose ps

    echo
    echo "===== Backend ====="
    curl -fsS --max-time 5 \
        http://127.0.0.1:8010/api/v1/health/database \
        || true

    echo
    echo "===== Frontend ====="
    curl -fsS --max-time 5 \
        http://127.0.0.1:3010/api/v1/health \
        || true

    echo
}

case "${1:-start}" in
    start)
        start_all
        ;;

    stop)
        stop_app frontend
        stop_app backend
        ;;

    restart)
        stop_app frontend
        stop_app backend
        start_all
        ;;

    status)
        show_status
        ;;

    logs)
        case "${2:-frontend}" in
            frontend|backend)
                tail -f "$RUN_DIR/${2:-frontend}.log"
                ;;
            *)
                echo "Usage: ./dev.sh logs frontend|backend"
                exit 1
                ;;
        esac
        ;;

    test)
        (
            cd "$ROOT/backend"
            .venv/bin/python -m pytest tests -v
        )
        (
            cd "$ROOT/frontend"
            npx tsc --noEmit
        )
        ;;

    db-stop)
        compose stop db
        ;;

    *)
        echo "Usage:"
        echo "  ./dev.sh start"
        echo "  ./dev.sh stop"
        echo "  ./dev.sh restart"
        echo "  ./dev.sh status"
        echo "  ./dev.sh logs frontend|backend"
        echo "  ./dev.sh test"
        echo "  ./dev.sh db-stop"
        exit 1
        ;;
esac
