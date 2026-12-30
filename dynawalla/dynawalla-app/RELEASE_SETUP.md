# Dynawalla — mobile release setup

Everything `.github/workflows/release-dynawalla.yml` needs before it can ship
`inc.corpora.dynawalla` to TestFlight internal and Play internal.

**No credential value appears in this repository, ever.** This file lists secret
**names** and how to produce each value. The repository is public (`G-11`).

A release run fails on a missing secret and names it. A green run alone does not prove a
store delivery: a push without a release tag, and an `artifact_only` run, upload nothing.

## Store records

The app records, the bundle id, the provisioning profile and Play App Signing are set up
once, by hand or by API; [STORE.md](../docs/STORE.md) says which is which. Two details the
workflow depends on:

- The App Store provisioning profile is named exactly `dynawalla appstore ci`. The
  workflow pins that name and checks it before building.
- The Play service account needs access to this app in Play Console. Access to one app
  does not carry to another.

## GitHub Actions secrets

Settings → Secrets and variables → Actions.

### Shared with Corpán

| Secret | What it is | Why it is reusable |
|---|---|---|
| `APPLE_DIST_CERT_P12` | `Apple Distribution: Corpora Inc`, base64 `.p12` | Team-wide, expires 2027-04-16. A distribution certificate signs any bundle id in team `F9AV5HKF6N`; it is the *profile* that is per-app. |
| `APPLE_DIST_CERT_PASSWORD` | the password on that `.p12` | same artifact |
| `ASC_KEY_ID` | App Store Connect API key id | The existing key is a **Team** key with Admin scope; it returns 200 on `/v1/bundleIds`, `/v1/certificates`, `/v1/profiles` and `/v1/users`. |
| `ASC_ISSUER_ID` | issuer id (one per team) | same key |
| `ASC_API_KEY_P8` | the `.p8` private key contents | same key |
| `PLAY_SERVICE_ACCOUNT_JSON` | Play publishing service account | The **identity** is reused. Its **access is not** — it needs the per-app grant above, and without it every call to this package returns 403. |

### Dynawalla's own

| Secret | What it is | How to produce it |
|---|---|---|
| `DYNAWALLA_APPLE_PROVISIONING_PROFILE` | the App Store `.mobileprovision` for `inc.corpora.dynawalla`, base64 | Mint the profile named `dynawalla appstore ci` (ASC API or the developer portal), download it, then `base64 -i dynawalla.mobileprovision \| pbcopy`. Profiles bind to one explicit bundle id, no wildcard spans both `com.corpora.*` and `inc.corpora.*`, and wildcards cannot carry IAP. Never copy another product's profile or its UUID. |
| `DYNAWALLA_ANDROID_KEYSTORE_B64` | the upload keystore, base64 | Generate it **outside the repository** (see below), then `base64 -i ~/.corpora-signing/dynawalla-upload.jks \| pbcopy`. Deliberately separate from Corpán's so one compromised key cannot risk two shipping apps. |
| `DYNAWALLA_ANDROID_KEYSTORE_PASSWORD` | the store password you chose above | you choose it |
| `DYNAWALLA_ANDROID_KEY_ALIAS` | the key alias you chose above | `upload` if you follow the command above |

`DYNAWALLA_ANDROID_KEY_PASSWORD` is deliberately **not** in the secrets table
above: `jarsigner` signing an AAB with a single-key keystore only needs
`-storepass`. Add it only if the keystore is ever created with a key password
that differs from the store password, and wire it as `-keypass` at the same
time.

### Where signing material lives — outside the repository

**`~/.corpora-signing/`**, never inside `dynawalla-app/`. The Vite dev server's
root contains `src-tauri/`, and `TAURI_DEV_HOST` binds that server to the LAN
for on-device testing, so a keystore generated into the project tree is both a
commit away from a public repo and readable by anything on the network. The
`.gitignore` entries and the hygiene job's signing-material guard are backstops,
not the plan.

```sh
mkdir -p ~/.corpora-signing && chmod 700 ~/.corpora-signing
keytool -genkeypair -v \
  -keystore ~/.corpora-signing/dynawalla-upload.jks \
  -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

Same for the Apple artifacts: export the `.p12`, the `.p8` and the
`.mobileprovision` into `~/.corpora-signing/` and base64 them from there. Once
each value is a GitHub Actions secret nothing in this tree needs the file again
— `release-dynawalla.yml` materialises each one in ephemeral runner storage
(the profile and the keystore under `$RUNNER_TEMP`, the certificate in a
throwaway keychain via `apple-actions/import-codesign-certs`).

Nothing in this repository wires a **local** signed Android build: the committed
`src-tauri/gen/android/app/build.gradle.kts` has no `signingConfigs`, and
`release-dynawalla.yml` builds an unsigned AAB and signs it with `jarsigner`. So
the keystore is only ever read by `base64 -i`, from wherever you put it.

Team ID `F9AV5HKF6N`, bundle id `inc.corpora.dynawalla` and the profile name are
**not** secrets — they are public in every shipped artifact and are committed.

### Repository variable

| Variable | Default | Meaning |
|---|---|---|
| `DYNAWALLA_PLAY_RELEASE_STATUS` | `draft` when unset | `completed` once the app has a published release; on an app that has never been published the API can only create drafts. |

## AWS

The secret path `dynawalla/store/credentials` in AWS Secrets Manager for
anything the store tooling needs outside CI. Do **not** widen
`corpan/content-packs/verify` — a live purchase-verify lambda reads it. Sharing a
developer account is not a reason to share a secret.

## What the workflow does with them

- Fails hard, naming each missing secret, before doing any work.
- Verifies the provisioning profile's `application-identifier` is
  `F9AV5HKF6N.inc.corpora.dynawalla` and its `Name` is `dynawalla appstore ci`
  *before* building, so a wrong profile costs seconds rather than an hour.
- Reads the finished IPA and AAB back and asserts the bundle id / applicationId,
  the build number, `targetSdk`, `ITSAppUsesNonExemptEncryption`, the iOS SDK
  version, the App Store icon's absence of an alpha channel (ITMS-90717), the
  absence of tracking APIs and of the forbidden Android permissions, and the
  presence of native debug symbols.
  Every one of those absence checks first proves its input was readable — an
  assertion whose "pass" branch is reachable when the file is missing is not an
  assertion.
- After each upload, queries App Store Connect and Play and fails unless **this
  run** put the build there. Presence is not enough: the build number is
  minutes-since-epoch, so the duplicate these checks exist to catch is already
  on the store under the wanted number. TestFlight requires the build's
  `uploadedDate` to be at or after the moment the run started; Play snapshots
  the track *before* the upload and requires the versionCode to have been
  **added**.

## Build numbers and queued releases

[RELEASE_ENGINEERING.md](../docs/RELEASE_ENGINEERING.md).
