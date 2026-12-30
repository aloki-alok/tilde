# Run your status page

One container checks your services, keeps their history and serves the page. Everything it needs is in one folder that you own.

Run it on a different server from your product, so the page still answers during an outage. Any small Linux server with Docker works, Intel or ARM.

## Start it

1. Start the container.

   ```sh
   mkdir -p my-status && docker run -d --name status --restart unless-stopped -p 8080:8080 -v ./my-status:/status ghcr.io/aloki-alok/uptime-status
   ```

2. Open `http://localhost:8080`. The starter page checks `https://example.com`.
3. Edit `my-status/status.config.json`: your name, your services and your links. Put your logo files in `my-status/assets/`. The [configuration guide](configuration.md) explains each field.
4. Restart, and the page shows your services.

   ```sh
   docker restart status
   ```

If the page does not come back, run `docker logs status`. It names the field to fix.

## Put it on your own address

Point a DNS record at the server, then put any HTTPS proxy in front of port 8080. With [Caddy](https://caddyserver.com), this one command gets the certificate too:

```sh
caddy reverse-proxy --from status.example.com --to localhost:8080
```

Then close port 8080 to the internet, so every visitor comes through the proxy: run `docker rm -f status`, and start it again with `-p 127.0.0.1:8080:8080`.

## Post an incident

```sh
docker exec -it status status incident open
```

It asks short questions, shows a preview, and publishes after you type `PUBLISH`. The page shows it within a minute. Run `docker exec -it status status --help` for updates, fixes and planned maintenance.

## Update it

```sh
docker pull ghcr.io/aloki-alok/uptime-status
docker rm -f status
```

Then run the start command again. Your folder keeps the config and the history.

## Back it up

`my-status` holds everything: the config, the logos, and the history in `data/`. Stop the container before you copy the folder, because a copy of a database in use can be incomplete.

```sh
docker stop status
cp -a my-status my-status-backup
docker start status
```

To restore, stop the container, put the copy back in place of `my-status`, and start it. If you turned on email, the copy also holds subscriber addresses, so keep it private.

## More guides

- [Configuration](configuration.md)
- [Email updates with Amazon SES](ses.md)
- [Bring your history from Uptime Kuma](kuma-history-migration.md)
- [Upgrade from an older version](upgrading.md)
- [Troubleshooting](troubleshooting.md)
