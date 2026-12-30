#!/bin/sh
set -eu

is_rootless() {
  ! grep -Eq "^ *0 +0 +4294967295$" /proc/self/uid_map
}

if [ "$(id -u)" != "0" ] || is_rootless; then
  exec "$@"
fi

mkdir -p /status
if [ "$(stat -c %u /status)" = "0" ] && [ -z "$(ls -A /status)" ]; then
  chown 1000:1000 /status
fi

exec su-exec "$(stat -c %u:%g /status)" "$@"
