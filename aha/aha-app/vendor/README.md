# Official Free2Z source previews

These MIT-licensed tarballs are built without source changes using the official `docs/free2z/sdk/SOURCE-PREVIEW.md` recipe. They are not registry releases.

- `free2z-tauri-plugin-f2z-api-0.1.0.tgz`: free2z/zuu commit `39ec2720c3aff5384c46f6f53fe655657c79c40e`, directory `wallet/plugins/tauri-plugin-f2z`, `npm ci && npm pack`.
- `free2z-sdk-0.1.0.tgz`: free2z/zuu commit `550c3ff29705620d53da25a1ae5da8f889778789`, directory `ts/free2z/sdk`, `npm ci && npm pack`.

Each package includes its upstream LICENSE. Native Rust must use the same plugin revision. No private absolute checkout dependency is needed. Rebuild from public immutable Git revisions, not a moving branch.

## `sdk-v0.3.0`

Both JavaScript packages under `free2z/sdk/sdk-v0.3.0/` and the native Cargo Git dependency (`tag = "sdk-v0.3.0"`) use the coordinated release tag `sdk-v0.3.0`, commit `6768350bba34c9eacf6700d40a7ad854f40f7809` (annotated tag object `e2f7bc68409987dcffb4c870b13f7db2a8a7054c`). The tag adds account identity (`preferredUsername`), `prompt: "login"` switching, `openManageAccount()`/`openDeleteAccount()`, and `reportCall`, over the 0.2.0 line (which added `tool_call_delta`). Built without source changes from `git archive sdk-v0.3.0` (directories `wallet/plugins/tauri-plugin-f2z` and `ts/free2z/sdk`), then `npm ci` and `npm pack` with Node 24.19.0. Each package includes its upstream LICENSE. SHA-256:

- `free2z-sdk-0.3.0.tgz`: `2810720fe988eb687bd4429e19eeed8450e5ddae4713e0f1d6fde0afcb3366e5`
- `free2z-tauri-plugin-f2z-api-0.3.0.tgz`: `b24fa3482d6d84a9d9faa7d9d0394ee5df8d2a8cddc17f59b43e5575f30c4e0e`

Upstream tests at the tag: TS SDK 80/80, guest API 9/9. `@free2z/sdk` 0.3.0 peers on `@free2z/tauri-plugin-f2z-api` `^0.3.0`. Move the crate and both tarballs together: a guest API newer than the plugin fails the new commands. The capability permits, on the trusted local main window, `f2z:allow-grant`, `f2z:allow-open-manage-account`, `f2z:allow-open-delete-account` and `f2z:allow-report-call`. It does not permit the `*-account-url` getters, which AHA does not use. On Android the plugin brings `androidx.browser` 1.9.0 and a `CustomTabsService` `<queries>` entry, which merge into the generated app manifest.
