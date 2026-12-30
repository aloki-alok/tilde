# Amazon SES

The container takes sign-ups and sends email through Amazon SES. It keeps subscribers in the same database as your history, sends a confirmation first, and reads bounces and complaints from an SQS queue. It does not create any AWS resource: you create the sender, the configuration set and the queue.

Keep both subscription acceptance and notification fanout disabled until every applicable gate below has passed in the site's selected AWS account and region.

## Configuration shape

The site schema accepts SES settings only when subscriptions are enabled:

```json
{
  "subscriptions": {
    "enabled": true,
    "doubleOptIn": true,
    "notificationFanoutEnabled": false,
    "delivery": {
      "provider": "ses",
      "region": "ap-south-1",
      "senderName": "Example status",
      "senderEmail": "status@example.com",
      "replyToEmail": "support@example.com",
      "contactListName": "example-status",
      "topicName": "service-updates"
    },
    "confirmationTtlSeconds": 86400,
    "resendCooldownSeconds": 300
  }
}
```

`contactListName` and `topicName` are labels in SES. The subscriber list that counts is in the SQLite database.

## Run it

When `subscriptions.enabled` is `true`, the container also starts the mail service. Put these variables in a file that only you can read, and add `--env-file mail.env` to the start command:

| Variable | Value |
| --- | --- |
| `STATUS_SES_CONFIGURATION_SET` | The SES configuration set |
| `STATUS_SES_FEEDBACK_QUEUE_URL` | The SQS queue that receives bounces and complaints |
| `STATUS_LOOKUP_PEPPER`, `STATUS_CONFIRMATION_PEPPER`, `STATUS_UNSUBSCRIBE_PEPPER`, `STATUS_RATE_LIMIT_PEPPER` | Four different random secrets of at least 32 bytes. Never change them later, or old links stop working |
| `STATUS_SUBSCRIPTION_ACCEPTANCE_ENABLED` | `true` to accept sign-ups |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Only when the server has no AWS role of its own |

Links in the emails use `https://` and `domains.primary`. The page must be behind an HTTPS proxy that sets `X-Forwarded-For`, because the sign-up limit counts requests per address. Start the container with `-p 127.0.0.1:8080:8080`. With a plain `-p 8080:8080`, a visitor can go around the proxy and the limit.

## Gate 1: sender readiness

- Verify the sending domain or address in the configured region.
- Enable and validate DKIM.
- Configure and validate a custom MAIL FROM domain when required by the site's deliverability policy.
- Publish SPF and DMARC records appropriate to the sending domain.
- Confirm the configured sender and reply-to identities match site policy.

AWS reference: [Creating and verifying identities in Amazon SES](https://docs.aws.amazon.com/ses/latest/dg/creating-identities.html).

## Gate 2: subscriber safety

- Confirm durable pending, active, unsubscribed, and suppressed states.
- Confirm double opt-in for every address.
- Confirm that the API returns non-enumerating public responses.
- Verify confirmation expiry, resend cooldown, and one-click unsubscribe.
- Ensure logs never contain raw addresses, confirmation tokens, or unsubscribe material.
- Reconcile local suppression with the SES account-level suppression list.

AWS references: [Subscription management](https://docs.aws.amazon.com/ses/latest/dg/sending-email-subscription-management.html) and [account-level suppression](https://docs.aws.amazon.com/ses/latest/dg/sending-email-suppression-list.html).

## Gate 3: feedback and failure handling

- Create the configured contact list and topic.
- Configure event publishing for delivery, bounce, complaint, rejection, and rendering failure outcomes.
- Prove hard bounces and complaints suppress later sends.
- Prove retries are bounded and ambiguous provider acknowledgements do not normally duplicate delivery.
- Prove the delivery kill switch stops queue consumption without deleting queued work.

AWS reference: [Add an event destination](https://docs.aws.amazon.com/ses/latest/dg/event-publishing-add-event-destination.html).

## Gate 4: sandbox exit

- Request production access in the exact region used by the site.
- While the account remains in the SES sandbox, send only to verified canary recipients.
- Confirm the approved sending quota and rate are sufficient for the intended subscriber volume.

AWS reference: [Request production access](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html).

## Gate 5: end-to-end canary

Trace subscribe, confirmation, activation, unsubscribe, hard bounce, complaint, suppression, retry, and kill-switch behavior. Confirm that a curated incident or maintenance revision is publicly visible before its related email is sent.

Only after this trace passes may an operator request separate approval to set `notificationFanoutEnabled` to true. Schema validation, a verified sender, or SES production access alone is not enough.
