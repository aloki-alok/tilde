# Move your Uptime Kuma history to the monitor

This guide copies daily history from Uptime Kuma into the monitor database. Your page then shows the old days next to the new ones. It imports daily history only, never incidents, maintenance or subscribers.

It works with Uptime Kuma **2.2.0** on **SQLite**. MariaDB and other versions are not supported. The command cannot read the version from the file, so check it in Kuma first.

You need a checkout of this repository, `sqlite3`, and a site config with one `https` source for each service (see [Run the monitor](run-the-monitor.md)).

Do all steps on one UTC day, before you first start the new monitor. Today is not imported, so a later start leaves empty days.

## Back up Kuma

Never copy a live database file or its `-wal` and `-shm` files. Run the import on a backup only.

1. On the Kuma host, make a backup outside Kuma's data folder.

   ```sh
   sqlite3 /absolute/path/kuma.db ".backup '/absolute/path/kuma-backup.sqlite'"
   ```

2. Check the backup, record its checksum and list the monitor IDs. The first line of output must be `ok`. Keep the backup unchanged until you no longer need to roll back.

   ```sh
   sqlite3 "file:/absolute/path/kuma-backup.sqlite?immutable=1" "PRAGMA integrity_check; SELECT id, name FROM monitor;"
   shasum -a 256 /absolute/path/kuma-backup.sqlite
   ```

## Map Kuma monitors to your services

The monitor checks only `https` sources, and the import reads only an `uptime-kuma` source. So you need a second config, used once.

1. Copy `status.config.json` to `kuma-import.config.json`. Keep `siteId` and every `componentId` the same.
2. Replace `monitoring.sources` with one Kuma source. The import never reads `connection`, but validation requires it.

   ```json
   "sources": [
     {
       "sourceId": "kuma",
       "adapter": "uptime-kuma",
       "connection": { "provider": "environment", "reference": "KUMA_UNUSED" }
     }
   ]
   ```

3. In each component, set `sourceId` to `kuma` and `monitorRef` to its Kuma monitor ID, such as `"11"`.
4. Remove components that have no full day of Kuma history. One such component stops the whole import.

## Import and verify

Run these commands from the repository.

1. Make the history file. Set `--cutoff` to 00:00 UTC today and `--exported` to the backup time.

   ```sh
   bun run status history inspect --site /absolute/path/kuma-import.config.json --source kuma --artifact /absolute/path/kuma-backup.sqlite --cutoff 2026-12-30T00:00:00Z --exported 2026-12-30T06:00:00Z --source-version 2.2.0 --out /absolute/path/history.bundle.json
   ```

2. Read the `Components` and `Daily rows` counts. Open the file and check a day with a known outage. There is no preview command.
3. Apply it to a new monitor database, with your `https` config.

   ```sh
   bun run status history apply --site /absolute/path/status.config.json --bundle /absolute/path/history.bundle.json --database /absolute/path/monitor.db
   ```

4. Verify it. Use the same `--database` path as in step 3, or verify fails.

   ```sh
   bun run status history verify --site /absolute/path/status.config.json --bundle /absolute/path/history.bundle.json --database /absolute/path/monitor.db
   ```

Apply refuses to overwrite a day that the database already has. Running it again changes nothing.

## Start the monitor

To run from the repository, start it with the same database. It writes `current.json` after one minute.

```sh
STATUS_SITE_CONFIG=/absolute/path/status.config.json STATUS_DATABASE=/absolute/path/monitor.db STATUS_OUTPUT_DIR=/absolute/path/public bun apps/monitor/src/index.ts
```

To run in Docker on an x86-64 server, move the database into a new, empty volume. An ARM build of the image does not start.

1. Make one complete file. `monitor.db` alone can be empty, because new data sits in `monitor.db-wal`.

   ```sh
   sqlite3 /absolute/path/monitor.db ".backup '/absolute/path/monitor-move.db'"
   ```

2. Copy `monitor-move.db` to the server. Build the image there as in [Run the monitor](run-the-monitor.md).
3. Create the container, copy the database in, give it to the monitor user and start. Without the third command the monitor stops with `readonly database`.

   ```sh
   docker create --name status-monitor --restart unless-stopped -v status-data:/data -v /absolute/path/my-status:/site:ro -e STATUS_SITE_CONFIG=/site/status.config.json -e STATUS_DATABASE=/data/monitor.db -e STATUS_OUTPUT_DIR=/data/public uptime-status
   docker cp /absolute/path/monitor-move.db status-monitor:/data/monitor.db
   docker run --rm --user root --entrypoint chown -v status-data:/data uptime-status monitor:monitor /data/monitor.db
   docker start status-monitor
   ```

4. Continue with step 3 of [Run the monitor](run-the-monitor.md).

## Roll back

Rollback deletes only the imported days. Days that the monitor recorded stay.

1. Back up the monitor database with `sqlite3`, as above.
2. See how many days will go.

   ```sh
   bun run status history rollback --site /absolute/path/status.config.json --bundle /absolute/path/history.bundle.json --database /absolute/path/monitor.db
   ```

3. Run the same command with `--yes` to delete them.
