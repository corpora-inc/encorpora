# Store notifications

The stores tell the verify Lambda when a subscription renews, lapses or is refunded:

- Google (real-time developer notifications): `POST /google-notifications`
- Apple (App Store Server Notifications, version 2): `POST /apple-notifications`

The base URL is in [terraform/README.md](terraform/README.md). The handlers (`terraform/lambda/verify_purchase.js`) skip duplicates, ask the store for the current state, extend the entitlement, credit partner renewals and reverse them on a refund.

## Google

`terraform/rtdn.tf` creates a Pub/Sub push subscription that signs its requests. The Lambda rejects a push it cannot verify, so the secret `corpan/content-packs/verify` must have `google.pubsubAudience` and `google.pubsubServiceAccount`.

In Play Console, open Monetization setup → Real-time developer notifications. The topic must be the Terraform output `rtdn_topic_for_play_console`. **Send test notification** should put a `[google-notification]` line in the CloudWatch log `/aws/lambda/corpan-verify-purchase`.

## Apple

The Lambda verifies Apple's signature. The secret must have `apple.rootCerts` and `apple.appAppleId`. Apple has no API to set the notification URL: in App Store Connect, open the app → App Information → App Store Server Notifications, and set the production and sandbox URLs to the `/apple-notifications` address, version 2. A delivery puts an `[apple-notification]` line in the same log.

## Alarm

`terraform/observability.tf` raises an alarm on handler errors and mails the address in the `alert_email` variable. The address must confirm the subscription in the mail Amazon sends after the first apply.

Field formats and how renewals are credited: [RENEWAL_ATTRIBUTION_SETUP.md](RENEWAL_ATTRIBUTION_SETUP.md).
