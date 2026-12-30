# Crediting partners for renewals

When a subscriber who used a partner's code renews, the partner is credited again. The stores must send renewal notices to the verify Lambda: [IAP_NOTIFICATIONS.md](IAP_NOTIFICATIONS.md) says how that is connected. The first purchase is credited without them.

`terraform/lambda/verify_purchase.js` finds the partner like this:

- **Apple:** `appAccountToken` in the signed transaction is the app's `subjectId`, which is locked to a code.
- **Google:** the notice carries a purchase token. Google's answer for that token has a hash of the `subjectId`, and the table index `GSI1` maps the hash back.

It then writes a renewal row to the `corpan-iap` table. A refund writes a negative one.

## Fields in the secret `corpan/content-packs/verify`

Read the secret, add the fields and write it back whole, so the others survive.

| Field | Value |
|---|---|
| `apple.appAppleId` | the app's Apple ID, a number, from App Store Connect → App Information |
| `apple.rootCerts` | JSON array of Apple's root certificates, each DER in base64. They are public: <https://www.apple.com/certificateauthority/> |
| `google.pubsubAudience` | the push endpoint URL |
| `google.pubsubServiceAccount` | the service account that signs the push, from `terraform/rtdn.tf` |

If both Google fields are missing, the Lambda rejects every Google notice.

## Check

Buy with a code in the sandbox and wait for a renewal. CloudWatch shows `[apple-notification]` or `[google-notification]`. Test purchases are never credited, so the table gains an `EVENT#` row with `kind: renewal` only for a real one. The full test matrix: [ATTRIBUTION_CORRECTNESS_RUNBOOK.md](ATTRIBUTION_CORRECTNESS_RUNBOOK.md).
