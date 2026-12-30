#!/bin/sh
set -eu

if [ "$(id -u)" != "0" ]; then
  exec "$@"
fi

mkdir -p /status
if [ "$(stat -c %u /status)" = "0" ] && [ -z "$(ls -A /status)" ]; then
  chown 1000:1000 /status
fi

exec su-exec "$(stat -c %u:%g /status)" "$@"
