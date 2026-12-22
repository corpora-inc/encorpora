# Dynawalla: publishing packs

How packs are built, framed and served is in [ARCHITECTURE.md](ARCHITECTURE.md) and [`../packs/`](../packs/README.md). The installer in `dynawalla-app/src-tauri/src/packs/mod.rs` can fetch a pack from one pinned origin, but nothing is published there. Before anything is, these are the lessons from Corpán's pack system:

- **Host versioned files on object storage, not on the Pages site.** `deploy-pages.yml` replaces the whole site with what the current tree builds, so an older version's URL stops working at the next deploy, and a pack the workflow does not build is a 404.
- **Never replace a published file in place.** Raise the version. Two files under one version number cannot be told apart on a device.
- **Ask before downloading.** Show the size and the progress, and carry on if the family declines.
- **A pack's identifiers are a public API.** The URL scheme and the plugin names are compiled into installed packs.
- **Uninstall must delete.** Check that every command the frontend invokes is registered in Rust; an unregistered delete command once left packs on disk.
