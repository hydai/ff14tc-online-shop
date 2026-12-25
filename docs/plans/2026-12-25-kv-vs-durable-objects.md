# Workers KV and Durable Objects for storefront sync

**Decision, 2026-12-25.** Keep player data in `TCSTORE` for both stores.
Moving to Durable Objects (DO) would save an estimated **$0 per month** at
current usage. Both services have room within the same Workers Paid plan.
Keep Taiwan's existing KV limiter and the Global candidate's native
[`GLOBAL_LIMITER`](2026-12-25-worker-rate-limiting.md). No changes to
characters, eight-character codes, purchases, wishlists or backups are needed.

## Observed usage

Cloudflare Analytics covered 30 complete UTC days, 2026-11-25 through
2026-12-24. The account totals include other projects. The storefront
figures cover the production profile Worker and `TCSTORE`. The Global
[release candidate](2026-12-25-global-store-acceptance.md) was still local.

| Meter | Workers Paid monthly allowance | Account usage | Share used | Storefront usage |
| --- | ---: | ---: | ---: | ---: |
| Worker requests | 10,000,000 | 167,500 | 1.68% | 5,100 |
| Worker CPU time | 30,000,000 ms | 3,160,618 ms | 10.54% | 5,303 ms |
| KV key reads | 10,000,000 | 7,130 | 0.07% | 6,580 |
| KV key writes | 1,000,000 | 7,490 | 0.75% | 7,250 |
| KV storage | 1 GB | 11.31 MB | 1.13% | 0.24 MB |
| DO requests | 1,000,000 | 108,865 | 10.89% | — |
| DO duration | 400,000 GB-s | 676.86 GB-s | 0.17% | — |
| DO SQLite rows read | 25 billion | 484,104 | 0.002% | — |
| DO SQLite rows written | 50 million | 35,603 | 0.071% | — |
| DO SQLite storage | 5 GB-month | 141.47 MB | 2.83% | — |

The storefront uses no DOs. Storage figures sum the December 24 peak bytes
per namespace and give an approximate comparison with the storage allowances.
Analytics can use sampling. The billing API returned HTTP 403, so the actual
[billing period and charges](https://developers.cloudflare.com/billing/manage/billable-usage/)
remain unverified.

The [Workers Paid minimum](https://developers.cloudflare.com/workers/platform/pricing/)
is $5 per account per month. Above the included amounts, [KV](https://developers.cloudflare.com/kv/platform/pricing/)
costs $0.50 per million reads and $5 per million writes.
[SQLite-backed DOs](https://developers.cloudflare.com/durable-objects/platform/pricing/)
cost $0.001 per million rows read and $1 per million rows written, plus
$0.15 per million DO requests and $12.50 per million GB-s of active duration
above their respective allowances. The calling Worker still incurs usage.

## Global shared purchases

Assume 100 visible tabs each [poll once a minute](../../src/app/global/useCloudSharing.ts)
for one hour a day for 30 days. At 60 successful polls per tab per day,
that adds 180,000 Worker requests in either design.
The native Global limiter adds no KV writes. A healthy [linked group](../../worker/src/accounts.ts)
of N characters costs 2N key reads per poll. An unlinked character costs one.

The alternative assumes one SQLite-backed DO per game account. Each poll
would make one RPC if the Worker could route directly to the account and
the object held all shared purchases. The current endpoint takes a character
ID, so resolving membership could require another lookup.

| Characters per group | KV design, extra key reads | DO design, extra RPCs |
| ---: | ---: | ---: |
| 2 | 720,000 | 180,000 |
| 4 | 1,440,000 | 180,000 |
| 8 | 2,880,000 | 180,000 |
| 16 | 5,760,000 | 180,000 |
| 32 | 11,520,000 | 180,000 |

With two characters per group and the same background traffic, KV reads
reach 7.27% of the monthly allowance. The alternative reaches 28.89% of
the DO request allowance. The remaining capacity before adding Global
traffic would cover about 2.50 million two-character polls on KV or
891,135 single-RPC polls on DOs. With 32 characters per group, even the
180,000 polls above would exceed the KV read allowance.

These scenarios exclude initial loads, focus changes, edits, migration,
additional Worker CPU, DO duration and SQLite operations.

## When to reconsider

Measure group sizes and polling volume after Global launches. Revisit DOs
if shared reads start driving overage charges or if concurrent membership
changes need [transactions within one account](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/).
If players need immediate cross-device updates, compare polling with
[hibernating WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/).
Evaluate Global independently and keep Taiwan's data and sync path intact.
