# infra/scripts

## revenue_report.py

Conversions, renewals, refunds, revenue and payout for each partner code over any period, by currency.

```bash
python3 corpan/infra/scripts/revenue_report.py               # last 28 days
python3 corpan/infra/scripts/revenue_report.py --since 7d
python3 corpan/infra/scripts/revenue_report.py --from 2026-06-01 --to 2026-07-01 --json
```

It needs `boto3` and read access to the DynamoDB table `corpan-iap` (credentials from `~/.env`, else the default AWS chain). Events with zero revenue, which is what most sandbox events have, are left out unless you pass `--include-test`.

Before paying anyone:

1. The payout is a share of **net** revenue: the store's reported proceeds, or gross less `--fee` when it reported none. Check that this is the basis agreed with the partner.
2. Amounts are in each buyer's currency. Nothing is converted.
3. The table says which order belongs to which partner. The stores' financial reports say what was settled.

Purchases without a code are not in the report, so this is not total revenue.

## backfill_two_zip.py

Adds the free preview and the signed full ZIP to narrations published before Corpán Plus. Run it without the apply flag first; `--help` lists the options.
