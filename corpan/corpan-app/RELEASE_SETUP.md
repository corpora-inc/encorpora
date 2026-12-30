# Mobile releases

`.github/workflows/release-mobile.yml` builds the signed iOS and Android apps and uploads them to **TestFlight** and **Play internal testing**. It runs when the version in `src-tauri/tauri.conf.json` changes on `main`, or by hand (`workflow_dispatch`, with a choice of platform and an `artifact_only` switch that builds without uploading). A platform whose secrets are missing is skipped with a warning.

It never publishes to the public stores. Promoting a build to production is a manual step in App Store Connect and Play Console.

## Cut a release

```bash
cd corpan/corpan-app
node scripts/bump-app-version.mjs minor   # or: patch, major, or an exact X.Y.Z
```

Promote `[Unreleased]` in `CHANGELOG.md`, commit, open a PR and merge it. The build number is the time in minutes since 1970, so it rises with every upload.

---

## The secrets to add (Settings → Secrets and variables → Actions)

### Apple / iOS → TestFlight

| Secret | What it is | Where to get it |
|---|---|---|
| `ASC_KEY_ID` | App Store Connect API **Key ID** | App Store Connect → Users and Access → **Integrations → App Store Connect API** → generate a key with **App Manager** role |
| `ASC_ISSUER_ID` | The **Issuer ID** on that same page | same page (one per team) |
| `ASC_API_KEY_P8` | The `.p8` private key **contents** | downloaded **once** when you create the key. `cat AuthKey_XXXX.p8` and paste the whole thing (incl. BEGIN/END lines) |
| `APPLE_DIST_CERT_P12` | Your **Apple Distribution** cert, base64 | On a Mac: Keychain → export the distribution identity as `.p12` → `base64 -i dist.p12 \| pbcopy` |
| `APPLE_DIST_CERT_PASSWORD` | password you set on that `.p12` | you choose it at export |
| `APPLE_PROVISIONING_PROFILE` | the App Store `.mobileprovision`, base64. The workflow expects its name to be `corpan appstore ci` | Download from developer.apple.com or `~/Library/MobileDevice/Provisioning Profiles/`, then `base64 -i profile.mobileprovision \| pbcopy` |

Team ID (`F9AV5HKF6N`) and bundle id (`com.corpora.corpan`) are already in the
repo, no secret needed.

### Google / Android → Play internal

| Secret | What it is | Where to get it |
|---|---|---|
| `PLAY_SERVICE_ACCOUNT_JSON` | Play publishing service account | Google Cloud (the project linked to Play) → create a service account → in **Play Console → Users & permissions**, invite it and grant **Release to testing tracks**. Paste the JSON |
| `ANDROID_KEYSTORE_B64` | your `upload-keystore.jks`, base64 | `base64 -i ~/.corpora-signing/corpan-upload-keystore.jks` (see below — it lives outside the repo) |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password | your existing keystore creds |
| `ANDROID_KEY_ALIAS` | key alias | " |
| `ANDROID_KEY_PASSWORD` | key password | " |

The app must exist in Play Console with an **internal testing** track and at
least one internal tester (you) before the first upload.

### Where the keystore lives — outside the repository

**`~/.corpora-signing/corpan-upload-keystore.jks`**, never inside the project
tree. `src-tauri/` is inside the Vite dev server's root, and `TAURI_DEV_HOST`
(on-device Android testing) binds that server to the **LAN** — see
`corpan/DEV_LOOP.md`. `.gitignore` keeps a `.jks` off GitHub, the hygiene job's
signing-material guard fails any PR that adds one, and `vite.config.ts`'s
`server.fs.deny` keeps it off the network. All three are backstops for a file
that should not be there in the first place.

Create the directory private, and generate there:

```sh
mkdir -p ~/.corpora-signing && chmod 700 ~/.corpora-signing
keytool -genkeypair -v \
  -keystore ~/.corpora-signing/corpan-upload-keystore.jks \
  -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

**Nothing in this repository wires a local signed Android build.** The committed
`src-tauri/gen/android/app/build.gradle.kts` has no `signingConfigs` and reads
only `tauri.properties`; nothing anywhere reads a `keystore.properties`. That is
deliberate on the CI side — `release-mobile.yml` builds an **unsigned** AAB and
signs it with `jarsigner` from `ANDROID_KEYSTORE_B64`, which is the correct
scheme for a Play upload key — so the release path never touches a local
keystore at all. `base64 -i` on the path above is the only thing you need it
for.

If you do wire a local release build, the Gradle signing block goes in that
committed `app/build.gradle.kts` (`tauri android init` will not overwrite an
existing file, so the Tauri template's version will never appear on its own),
and `storeFile` must be the **absolute** path
`/Users/<you>/.corpora-signing/corpan-upload-keystore.jks`. Keep the passwords
out of the tree: a `keystore.properties` next to it is git-ignored and the
hygiene guard rejects it by name, but an env var is better.

**If a keystore already exists at `corpan-app/src-tauri/upload-keystore.jks`**,
move it — `mv corpan-app/src-tauri/upload-keystore.jks
~/.corpora-signing/corpan-upload-keystore.jks`. Losing this file means a new
upload key and a Play support request, so verify the copy before deleting
anything. Nothing in CI changes.
