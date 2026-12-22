# Production setup for packs

What exists outside this directory, and where it is defined.

| Piece | Where |
|---|---|
| Pack ZIPs and `catalog-v3.json` | GitHub Pages, by `.github/workflows/deploy-pages.yml` |
| Bucket, CDN, verify Lambda, code table, alarms | [`corpan/infra/terraform`](../../../infra/terraform/README.md) |
| Store products, notifications and signing key | [`corpan/infra/IAP_SETUP_RUNBOOK.md`](../../../infra/IAP_SETUP_RUNBOOK.md) |
| Store API tools | [`corpan/infra/STORE_AUTOMATION.md`](../../../infra/STORE_AUTOMATION.md) |

The app calls the verify API at the default in `purchase.ts`; `VITE_GAME_VERIFY_URL` overrides it. The request and response shapes are in `purchase.ts` and `corpan/infra/terraform/lambda/verify_purchase.js`.
