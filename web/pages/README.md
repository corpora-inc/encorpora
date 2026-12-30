# encorpora.io

The site is one static build, `web/io/out/`, made of three parts:

| Part | Source | Served at |
|---|---|---|
| Next.js site | [`web/io/`](../io/README.md) | `/` |
| Corpán pages and the pack catalogs | `web/pages/` (`build.js`, `templates/`) from `web/data/packs.json` | `/corpan/`, `/corpan/packs/` |
| Pack builds | `corpan/packs/*/` | `/corpan/packs/<pack>/` |

[`deploy-pages.yml`](../../.github/workflows/deploy-pages.yml) builds every part and publishes on a push to `main` that touches them. Each deploy replaces the whole site, so a pack it does not build is a 404.

## Run it

From the repository root:

```sh
./web/scripts/setup.sh   # once: install dependencies
npm run dev              # http://localhost:8000, rebuilds on change
```

`npm run dev` serves Next.js through a proxy (`web/scripts/dev-server.js`; `DEV_PORT` changes the port), with only Hover Runner, Juice Squeeze and Hanzipan built locally. To check a static build with the same three packs, run `./web/scripts/serve-local.sh`.

`node web/pages/build.js <output-dir>` builds the Corpán pages alone. `SITE_ORIGIN=http://<host>:8000` points the catalog's install URLs at a local server, to test installs on a device.

## Add a pack

1. Add its entry to `web/data/packs.json`. `listed: false` keeps it off the public list; `avatarSource` names an image in the repository, copied at build time.
2. Add its install, build, package and copy steps to `deploy-pages.yml`.
3. To have it in local development, add it to `web/scripts/watch-packs.js` and the root `package.json`.
