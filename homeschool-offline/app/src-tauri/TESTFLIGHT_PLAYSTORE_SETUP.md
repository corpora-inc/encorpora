# Homeschool Offline: signing and release by hand

No CI workflow builds this app. Bundle id on both stores: `com.corpora.homeschool`. Run the commands from `homeschool-offline/app/`.

No password, `.p8` key, key id, issuer id or `.mobileprovision` file belongs in a tracked file: this repository is public.

Raise `version` in `src-tauri/tauri.conf.json` first. Both stores also refuse a build number that is not higher than the last.

## iOS

1. The App Store provisioning profile and the distribution certificate must be installed on the Mac. `security find-identity -v -p codesigning` lists the certificates.
2. `src-tauri/ios/project.yml` and `src-tauri/ios/ExportOptions.plist` name the team, the signing identity and the profile. A wildcard profile cannot carry capabilities such as in-app purchase or push; an app that needs one needs an explicit App ID and its own profile.
3. Build, then upload with Transporter or `fastlane ios beta`:

```sh
npm run tauri ios build
# src-tauri/gen/apple/build/arm64/Homeschool Offline.ipa
```

## Android

The Gradle project has no signing configuration, so sign the bundle after the build:

```sh
npm run tauri android build
AAB=src-tauri/gen/android/app/build/outputs/bundle/universalRelease/app-universal-release.aab
jarsigner -keystore src-tauri/upload-keystore.jks "$AAB" homeschool-offline
src-tauri/scripts/test-16kb.sh "$AAB"     # 16 KB page alignment of every native library
```

Use the upload key registered for the Play listing, with its own alias. `generate-android-keystore.sh` makes a new key (alias `homeschool-offline`); Play accepts a new key only after an upload-key reset. The keystore is git-ignored.

Upload in Play Console, or with `fastlane android internal`. Fastlane reads a Play service-account key from `fastlane/google-play-key.json` (git-ignored); the account needs access to this app in Play Console.

If the generated Android project is made again (`npm run tauri android init`), restore the camera permission in its manifest and run `scripts/patch-android.sh` from `src-tauri/`.
