#!/usr/bin/env bash
set -euo pipefail

image="$1"
port="${2:-8080}"
name="verify-container-$$"
folder="$(mktemp -d)"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true; docker run --rm --entrypoint rm -v "$folder:/folder" "$image" -rf /folder/new /folder/broken; rm -rf "$folder"' EXIT

wait_for_page() {
  for _ in $(seq 40); do
    if curl -fs "http://localhost:$port/" | grep -q "$1"; then return 0; fi
    sleep 0.5
  done
  docker logs "$name"
  echo "The page never showed: $1" >&2
  return 1
}

mkdir "$folder/new" "$folder/broken"
docker run -d --name "$name" -p "$port:8080" -v "$folder/new:/status" "$image" >/dev/null
wait_for_page "My service"
curl -fs "http://localhost:$port/current.json" | grep -q '"schemaVersion":"1.0.0"'
test "$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:$port/data/monitor.db")" = 404
docker exec "$name" status incident list | grep -q "No incidents"
test "$(stat -c %u "$folder/new/status.config.json")" = "$(id -u)"
echo "A new folder becomes a running page, and its files belong to you"

docker exec "$name" sed -i 's/"displayName": "My service"/"displayName": "Acme"/' /status/status.config.json
docker stop "$name" >/dev/null
docker start "$name" >/dev/null
wait_for_page "Acme"
echo "An edit shows after a restart"

echo '{}' | docker run -i --rm --entrypoint tee -v "$folder/broken:/status" "$image" /status/status.config.json >/dev/null
if message="$(docker run --rm -v "$folder/broken:/status" "$image" 2>&1)"; then
  echo "A broken config was accepted" >&2
  exit 1
fi
grep -q "/displayName" <<<"$message"
echo "A broken config names the field to fix"
