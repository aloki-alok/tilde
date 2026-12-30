#!/bin/sh
exec run-as-folder-owner bun /app/apps/monitor/src/index.ts --operator "$@"
