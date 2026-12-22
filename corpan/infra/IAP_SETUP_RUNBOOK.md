# In-app purchase setup

Corpán Plus is one subscription group with two products, the same ids in both stores: `corpan.sub.monthly` and `corpan.sub.annual`. Books bought one at a time are no longer sold; their owners keep them.

Set prices, trials and offers with [`asc/`](asc/README.md) and [`play/`](play/README.md). The regional price table is [`pricing/pricing-matrix.json`](pricing/pricing-matrix.json).

## A new product

- **App Store Connect:** create it, add a price, a localization and a review screenshot, and attach it to an app version for its first review.
- **Play Console:** create the subscription and its base plan, then activate both.
- Point the stores' notifications at the verify Lambda: [IAP_NOTIFICATIONS.md](IAP_NOTIFICATIONS.md).

## The verify secret

The Lambda reads `corpan/content-packs/verify` in AWS Secrets Manager. The shape is the placeholder in `terraform/main.tf`; the real values are set by hand, never in this repository. Change one field by reading the secret, editing it and writing it back, so the other fields survive.

## The CloudFront signing key

Full narration ZIPs are served by signed URL.

```bash
umask 077
openssl genrsa -out ~/.corpora-signing/cf-signing-private.pem 2048
openssl rsa -in ~/.corpora-signing/cf-signing-private.pem -pubout
```

The public key goes in the Terraform variable `cloudfront_signing_public_key_pem`, the private key in the secret as `cloudfront.signingPrivateKey`. Replacing the key breaks downloads until both are in place.

## Test

- **Apple:** create a sandbox tester in App Store Connect and sign in with it on the device. Sandbox subscriptions renew on a shortened clock.
- **Google:** add the account under Settings → License testing and install the app from the internal testing track.
- On iOS, use a device build (`npm run tauri ios dev`); [MANUAL.md](../corpan-app/src-tauri/MANUAL.md) says why Xcode's StoreKit testing does not work here.
