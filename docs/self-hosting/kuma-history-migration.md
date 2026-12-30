# Move your Uptime Kuma history to the monitor

This guide copies daily history from Uptime Kuma into the monitor database. Your page then shows the old days next to the new ones. It imports daily history only, never incidents, maintenance or subscribers.

It works with Uptime Kuma **2.2.0** on **SQLite**. MariaDB and other versions are not supported. The command cannot read the version from the file, so check it in Kuma first.

You need a checkout of this repository, `sqlite3`, and a `my-status/status.config.json` with one `https` source for each service (see [Run your status page](README.md)).

Do all steps on one UTC day, before you first start the container with your own services. Today is not imported, so a later start leaves empty days.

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
3. Create the data folder, then apply the history to a new database, with your `https` config.

   ```sh
   mkdir -p /absolute/path/my-status/data
   ```

   ```sh
   bun run status history apply --site /absolute/path/my-status/status.config.json --bundle /absolute/path/history.bundle.json --database /absolute/path/my-status/data/monitor.db
   ```

4. Verify it. Use the same `--database` path as in step 3, or verify fails.

   ```sh
   bun run status history verify --site /absolute/path/my-status/status.config.json --bundle /absolute/path/history.bundle.json --database /absolute/path/my-status/data/monitor.db
   ```

Apply refuses to overwrite a day that the database already has. Running it again changes nothing.

## Start the page

Start the container as in [Run your status page](README.md), with this `my-status` folder. The old days are on the page from the first start.

To move to another server first, copy the whole `my-status` folder. `monitor.db` alone can be empty, because new data sits in `monitor.db-wal` beside it.

## Roll back

Rollback deletes only the imported days. Days that the monitor recorded stay.

1. Stop the container with `docker stop status`, and copy the `my-status` folder.
2. See how many days will go.

   ```sh
   bun run status history rollback --site /absolute/path/my-status/status.config.json --bundle /absolute/path/history.bundle.json --database /absolute/path/my-status/data/monitor.db
   ```

3. Run the same command with `--yes` to delete them, then run `docker start status`.
