---
name: status-incident-write
description: Write and prepare a public incident or maintenance update for an uptime-status page. Use when a service is failing or slow and customers should know, when an open incident needs its next update or is fixed, or when planned work needs a notice.
---

# Write a status update

You draft, and a person publishes. The text goes to every customer, and an email cannot be taken back.

1. **Collect the facts.** What fails for a customer, which services on the page it touches, when it started, and whether a workaround exists. Take times from logs or checks. Done when each fact has a source, or is marked unknown.
2. **Pick the impact by what customers feel.**

   | Customers feel | Impact |
   | --- | --- |
   | It works, but slowly or with some errors | `degraded` |
   | One part of it fails | `partial_outage` |
   | Most of it fails | `major_outage` |

3. **Draft the title and message.**
   - Title: what the customer sees, in under eight words. "Some calls fail to connect".
   - Message: two or three short sentences. What is happening, what the customer can do, and what you are doing.
   - Say "outage", "failing" or "slow". Give the cause only once it is confirmed.
   - Supplier names, hosts, people and customer names stay out.
4. **Show the draft with its impact and services.** Ask whether to email subscribers. Done when the person approves the exact text.
5. **Give the person the command to run on the monitor's server.** It asks short questions, shows a preview, and publishes only after they type `PUBLISH`.

   ```sh
   docker exec -it <monitor container> status incident open
   ```

   The command sets the start time to the moment it runs. If the problem began earlier, say so in the message, as in "Since 09:19 UTC".

   Later steps use `incident update <slug>` and `incident resolve <slug>`. Planned work uses `maintenance schedule`, `update`, `complete` or `cancel`. Add `--notify` only when the person said yes to email.
6. **Check the page.** Read `https://<status site>/current.json` until the update shows in `activeIncidents`, `scheduledMaintenance` or `recentEvents`. Done when it is there with the approved text.

## The next update

Post again when the cause is found, when a fix is in, and when it is over. In between, post at least once an hour, even if nothing changed.

The last update says what happened and what changed so it does not happen again. If the cause is still unknown, say that.
