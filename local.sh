#!/usr/bin/env bash

set -euo pipefail

cd "$(dirname "$0")"

MODE="local"

if [[ "${1:-}" == "--coder" ]]; then
    MODE="coder"
    shift
fi

if [[ ! -f .env.local ]]; then
    (
        umask 077

        printf 'PORTFLOW_LOCAL_PROJECT=portflow-local-%s\n' \
            "$(od -An -N6 -tx1 /dev/urandom | tr -d ' \n')"

        printf 'POSTGRES_PASSWORD=%s\n' \
            "$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')"

        printf 'PORTFLOW_LOCAL_PORT=13010\n'
    ) > .env.local
    chmod 600 .env.local
fi

set -a
source .env.local
set +a

if [[ ! "$PORTFLOW_LOCAL_PROJECT" =~ ^portflow-local-[a-f0-9]{12}$ ]]; then
    echo "Invalid Compose project name."
    exit 1
fi

COMPOSE=(
    docker compose
    --env-file .env.local
    -p "$PORTFLOW_LOCAL_PROJECT"
    -f compose.portable.yaml
)

if [[ "$MODE" == "local" ]]; then
    COMPOSE+=(-f compose.local.yaml)
fi

case "${1:-status}" in
    up)
        "${COMPOSE[@]}" up -d --build
        ;;
    stop)
        "${COMPOSE[@]}" stop
        ;;
    down)
        "${COMPOSE[@]}" down
        ;;
    status)
        "${COMPOSE[@]}" ps -a
        ;;
    logs)
        "${COMPOSE[@]}" logs -f
        ;;
    config)
        "${COMPOSE[@]}" config --quiet
        echo "Configuration valid."
        ;;
    smoke)
        "${COMPOSE[@]}" exec -T frontend node -e '
        (async () => {
            for (const path of ["/", "/api/v1/health", "/api/v1/health/database", "/api/v1/dashboard"]) {
                const r = await fetch("http://127.0.0.1:3010" + path);
                console.log(r.status, path);
                if (!r.ok) process.exit(1);
            }
        })().catch(() => process.exit(1));
        '
        ;;
    *)
        echo "Usage: ./local.sh [--coder] {up|stop|down|status|logs|config|smoke}"
        exit 1
        ;;
esac
