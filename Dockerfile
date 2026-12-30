# syntax=docker/dockerfile:1

FROM oven/bun:1.3.14-alpine AS source
WORKDIR /app
COPY . .
RUN bun install --frozen-lockfile --production \
  && rm -rf node_modules/.bun/*-gnu@* node_modules/.bun/@img+* /root/.bun/install/cache

FROM source AS binaries
RUN bun build --compile apps/monitor/src/index.ts --outfile /monitor
RUN bun build --compile apps/api/src/server.ts --outfile /status-api

FROM alpine:3.22 AS monitor
WORKDIR /app
RUN apk add --no-cache libstdc++ && addgroup -S monitor && adduser -S -G monitor -h /app -H monitor
COPY --from=binaries /monitor /usr/local/bin/monitor
COPY --from=binaries /status-api /usr/local/bin/status-api
RUN printf '#!/bin/sh\nexec /usr/local/bin/monitor --operator "$@"\n' > /usr/local/bin/status && chmod 755 /usr/local/bin/status
RUN mkdir -p /data && chown -R monitor:monitor /app /data
VOLUME ["/data"]
USER monitor
ENTRYPOINT ["/usr/local/bin/monitor"]

FROM source AS server
RUN apk add --no-cache su-exec tini
COPY docker/run-as-folder-owner.sh /usr/local/bin/run-as-folder-owner
COPY docker/status.sh /usr/local/bin/status
RUN mkdir -p apps/web/dist apps/web/.astro node_modules/.astro node_modules/.vite apps/web/node_modules/.astro apps/web/node_modules/.vite \
  && chmod -R a+rwX apps/web node_modules/.astro node_modules/.vite
ENV HOME=/tmp ASTRO_TELEMETRY_DISABLED=1 NODE_ENV=production \
  STATUS_SITE_CONFIG=/status/status.config.json STATUS_DATABASE=/status/data/monitor.db
VOLUME ["/status"]
EXPOSE 8080
HEALTHCHECK --interval=30s --start-period=60s CMD wget -q -O /dev/null http://127.0.0.1:8080/current.json
ENTRYPOINT ["tini", "--", "run-as-folder-owner"]
CMD ["bun", "apps/server/src/index.ts", "/status"]
