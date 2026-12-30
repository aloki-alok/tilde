# Bring your history from Uptime Kuma

One command copies the finished days from an Uptime Kuma backup to your status page. It copies daily history only, never incidents, maintenance or subscribers.

It is tested with the tables of Uptime Kuma **2.2.0** on **SQLite**. MariaDB is not supported. Your page must already run (see [Run your status page](README.md)).

## Import the days

1. On the Kuma host, make a backup. Never copy the live `kuma.db` file.

   ```sh
   sqlite3 /path/to/kuma.db ".backup '/path/to/kuma-backup.sqlite'"
   ```

2. List the monitor numbers.

   ```sh
   sqlite3 /path/to/kuma-backup.sqlite "SELECT id, name FROM monitor"
   ```

3. Copy `kuma-backup.sqlite` into your `my-status` folder.
4. Import it. Write one `service=monitor` pair for each service: its `componentId` from `status.config.json`, then the Kuma number.

   ```sh
   docker exec status status history import /status/kuma-backup.sqlite website=1 api=2
   ```

The command prints how many days each service got. The page shows them within two minutes.

- Today is not imported, because the day is not finished.
- A day that your new page already measured stays as it is.
- The page keeps the last 360 days, or `monitoring.retention.dailyDays` if you set it. Older days go away at the next daily cleanup.
- You can run the command again. It replaces the days it imported before.

Delete the backup from `my-status` when the page looks right.

## Undo it

```sh
docker exec status status history undo
```

This removes every imported day, from older versions too. Days that your page measured stay.
