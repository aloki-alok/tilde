# Troubleshooting

Start with the log. It names what is wrong in most cases.

```sh
docker logs --tail 50 status
```

## The container keeps restarting

The log says "Fix status.config.json" and lists each field. The usual causes:

- A hostname includes `https://`, a path, or a trailing dot.
- A field name has a typo. Unknown fields are refused.
- An asset path does not start with `./`, or the file is missing.
- Two of the five colors are the same, or text on one of them is hard to read.
- `staleAfterSeconds` is less than twice `pollIntervalSeconds`.
- A component points at a `sourceId` that does not exist.

## A restart says "Address already in use"

Some Podman versions fail on `docker restart` for any container with a port. Stop it, then start it:

```sh
docker stop status && docker start status
```

## The page says status data is delayed

The last check is older than `staleAfterSeconds`. The container stopped, or the server's clock is wrong. Do not raise the limit to make the page look healthy.

If you just added or removed a service, reload the page. A browser tab from before the change refuses the new data.

## The page shows an outage, but the service works

The check runs from your status server, not from your laptop. Run it from there:

```sh
docker exec status wget -S -O /dev/null https://api.example.com/health
```

The check needs an answer from 200 to 299 within 10 seconds, without a login. Change `acceptedStatus` or `timeoutMs` if your service answers differently.

## Response times are missing

Set `showLatency` to `true` on the component. The chart appears after the first checks.

## An incident does not show

It takes up to a minute. If it takes longer, look for `page.build_failed` or `publish.build_failed` in the log.

## Emails do not arrive

Email problems never stop the page.

- `mail.stopped`: a variable from [Amazon SES](ses.md) is missing or wrong. The line above it names the variable.
- `mail.worker_failed`: a send failed. Check the sender, the region, and whether the account is still in the SES sandbox.
- `mail.feedback_failed`: the feedback queue cannot be read.

The full checklist is in [Amazon SES](ses.md).

## The history import is refused

The import reads a backup of an Uptime Kuma 2 SQLite database, never a live one. The error names the service or monitor to fix, and nothing is written until every pair is right. Every step is in [Bring your history from Uptime Kuma](kuma-history-migration.md).

## Report a problem

Include the log, the version of the image, and your config without private addresses. Never include AWS keys, `mail.env`, or subscriber data.
