# Terraform: Corpán infrastructure

The S3 bucket and CDN for content, the purchase-verification Lambda and its API, the code and purchase table, store notifications, analytics, alarms, and the Corpan City presence server.

State is in S3 (`backend.tf`). There is no lock, so only one person may apply at a time.

```bash
cd corpan/infra/terraform
(cd lambda && npm ci)     # the archive includes node_modules; without it the Lambda cannot start
terraform init
terraform plan
terraform apply
```

You need AWS credentials for the account that holds the state bucket, and Google Cloud credentials for `rtdn.tf`.

- `enable_cdn` and `enable_premium_content` are **off by default**. Set them as production has them, or a plan will propose to remove live resources. Read the plan before you apply.
- The presence server has its own steps: [server/DEPLOY.md](../../packs/corpan-city/server/DEPLOY.md).
- Secret values are not in Terraform. The secret `corpan/content-packs/verify` ignores changes to its value, so an apply does not overwrite it.
- Lambda trust store: [tls-trust/README.md](tls-trust/README.md).

## Live endpoints

| What | Value |
|---|---|
| Verify API | `https://dzxrs4szm7.execute-api.us-east-2.amazonaws.com/prod` |
| CDN | `https://d38iwc9748jekz.cloudfront.net` |
| Bucket | `corpan-prod` (us-east-2) |

`terraform output` prints the rest.
