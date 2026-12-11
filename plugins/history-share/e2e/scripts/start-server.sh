#!/usr/bin/env bash
# Starts a throwaway Mattermost, creates the test users/team and installs the plugin
# tarball from ../dist. Usage: MM_VERSION=12.0.0 ./scripts/start-server.sh
set -euo pipefail
cd "$(dirname "$0")/.."

if docker compose version >/dev/null 2>&1; then COMPOSE=(docker compose); else COMPOSE=(docker-compose); fi
mmctl() { "${COMPOSE[@]}" exec -T mattermost /mattermost/bin/mmctl --local "$@"; }

echo "Starting Mattermost ${MM_VERSION:-11.7.11}…"
"${COMPOSE[@]}" up -d --wait postgres >/dev/null
"${COMPOSE[@]}" up -d mattermost >/dev/null
for _ in $(seq 1 90); do
    if [ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8073/api/v4/system/ping)" = 200 ]; then break; fi
    sleep 2
done
mmctl version | grep -m1 Version

mmctl user create --email admin@example.com --username admin --password 'Test-Passw0rd!' --system-admin --email-verified >/dev/null 2>&1 || true
for u in member newcomer; do mmctl user create --email "$u@example.com" --username "$u" --password 'Test-Passw0rd!' --email-verified >/dev/null 2>&1 || true; done
mmctl team create --name e2e --display-name "E2E" >/dev/null 2>&1 || true
mmctl team users add e2e admin member newcomer >/dev/null 2>&1 || true

CONTAINER=$("${COMPOSE[@]}" ps -q mattermost)
install() { # <tarball> <plugin id>
    docker cp "$1" "$CONTAINER:/mattermost/data/plugin.tar.gz"
    mmctl plugin add --force /mattermost/data/plugin.tar.gz
    mmctl plugin enable "$2"
}

TARBALL=$(ls -t ../dist/*.tar.gz | head -1)
install "$TARBALL" dev.patika.history-share
echo "Ready: http://localhost:8073 (admin / member / newcomer, password Test-Passw0rd!) with $(basename "$TARBALL")"
