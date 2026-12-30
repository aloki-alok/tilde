# Run the monitor and publish the page

The monitor checks every `https` source in your config and writes `current.json` once a minute. The page is static files, and visitors' browsers read `current.json` from the same address.

You need a small x86-64 server with Docker, a checkout of this repository with `bun install --frozen-lockfile` done, a static host, and a valid `status.config.json`.

1. Build the image.

   ```sh
   docker build -t uptime-status .
   ```

2. Start the monitor. Keep `/data` on a volume, because it holds your history.

   ```sh
   docker run -d --name status-monitor --restart unless-stopped \
     -v status-data:/data \
     -v /absolute/path/my-status:/site:ro \
     -e STATUS_SITE_CONFIG=/site/status.config.json \
     -e STATUS_DATABASE=/data/monitor.db \
     -e STATUS_OUTPUT_DIR=/data/public \
     uptime-status
   ```

3. Wait a minute, then copy out the first snapshot.

   ```sh
   docker cp status-monitor:/data/public/current.json ./current.json
   ```

4. Build the page.

   ```sh
   bun run status build --site /absolute/path/my-status/status.config.json --snapshot ./current.json
   ```

5. Upload `apps/web/dist` to your static host.
6. Every minute, copy the monitor's `current.json` to the root of that host. Send it with `Cache-Control: no-cache`.
7. Open the page and wait two minutes. "Last checked" must stay under a minute or two. If it grows, step 6 is not running.

## Add or remove a service

Change `status.config.json`, restart the monitor, then repeat steps 3 to 5. Until you upload the new page, the old one refuses the new data and says that its status is delayed.

## Post an incident

```sh
docker exec -it status-monitor status incident open
```

It asks short questions, shows a preview, and publishes after you type `PUBLISH`. Run `status --help` in the container for every command.
