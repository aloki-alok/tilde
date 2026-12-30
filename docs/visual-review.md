# Visual review

Every picture here uses generated example data. A deployment brings its own name, services, links, logo and colors through `status.config.json`.

## Each situation

| | |
| --- | --- |
| **Operational** ![Green page with the words All good](assets/status-operational.png) | **Maintenance planned** ![Green page with a planned maintenance notice](assets/status-planned.png) |
| **Under maintenance** ![Blue page with the words Planned work](assets/status-maintenance.png) | **Degraded** ![Amber page with the words Running slow](assets/status-degraded.png) |
| **Outage** ![Red page with the words Service outage](assets/status-outage.png) | **Data is late** ![Grey page with the words Status delayed](assets/status-delayed.png) |

Late or missing data turns the page grey and each service reads "No data". It never reads as healthy.

## Past incidents

![A past incident unfolded in place with its timeline](assets/past-incident.png)

## Email sign-up

| | |
| --- | --- |
| ![Sign-up dialog with an email address](assets/sign-up.png) | ![Check your inbox, with an envelope drawn in text](assets/sign-up-sent.png) |

## Emails

| Confirm | Outage |
| --- | --- |
| ![Confirmation email](assets/email-confirm.png) | ![Outage email](assets/email-outage.png) |

| Fixed | Maintenance |
| --- | --- |
| ![Resolved email](assets/email-fixed.png) | ![Maintenance email](assets/email-maintenance.png) |

## Phone

| | |
| --- | --- |
| ![Operational page on a phone](assets/phone-operational.png) | ![Outage page on a phone](assets/phone-outage.png) |

## Review it yourself

Run `bun run dev` and open `http://localhost:4321/v/outage/`. The other names are `operational`, `planned`, `maintenance`, `degraded` and `delayed`. These routes exist only in example mode.

Check each one at desktop and phone width:

- The state is clear without color: the word, the character and the wave shape all change.
- Long service names wrap, and nothing scrolls sideways.
- A tap, a hover and the arrow keys all show the details of a day.
- With reduced motion on, the art stands still.

Run `bun run screenshots` to take every picture on this page again.
