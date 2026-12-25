# Global storefront acceptance, 2026-12-25

The local release candidate passed the checks below. The
[production Worker](#production-worker-release) went live before the Pages
release. All checks used the existing catalogs.

## Catalogs and browser behavior

The [browser suite](../../scripts/storefront.browser.ts) runs the static
export with intercepted requests and synthetic profiles.

- The JP and US snapshots each contained 845 products, including 19 sale
  prices, one free listing and 44 account-wide products. Across six market
  and language combinations, all 5,070 cards matched their expected names,
  language tags, prices, currencies and official links. The 693 reviewed
  translations were used where available. Other products kept their regional
  names in the Traditional Chinese view.
- A wishlist covering both catalogs and one delisted ID totaled JPY 735,746
  and USD 6,710.90. Filtering to account-wide products preserved the totals.
  The missing ID was reported separately in each market.
- Two browsers exercised character import, account management, shared
  purchases, unlinking and recovery after a lost response. A rejected group
  creation now suggests retrying in all three languages. The local group
  remains intact until creation succeeds.
- A separate Chrome layout check covered 12 widths from 320 to 1,440 px
  with a long character name, a full wishlist and the US region selected.
  The catalog, comparison and group panel fit in all three languages.

## Taiwan Worker upgrade

The local [upgrade test](../../scripts/tcUpgrade.browser.ts) passed in Chrome.
It rebuilt the [Taiwan Pages release](https://github.com/hydai/ff14tc-online-shop/commit/cdc596222be4860bd79f0b79492321af58d164f0)
from Git. Both Worker configurations named the same script and `TCSTORE`
namespace. The test ran their handlers against Wrangler's temporary local
bindings with remote access disabled.

- A Taiwan tab saved purchases and a wishlist through the old handler,
  exported a JSON backup and stayed open while the handler changed.
  The new handler accepted the original cross-origin PUT preflight.
- A separate phone-sized browser context imported the eight-character
  code. A third context restored the backup alongside an existing
  character and exported an identical file, byte for byte.
- The open Taiwan tab and a current Global tab edited characters with
  identical IDs. Their local profiles and KV records stayed separate.
  Refocusing each Taiwan device brought in the other device's edits.
  The old handler could still read the final Taiwan record.

The backup matched the cloud version when restored. This check covers
sequential edits to one Taiwan character. It does not measure production
KV propagation or resolve conflicting writes from two devices.

## Local Worker checks

Wrangler's dry run included both `TCSTORE` and `GLOBAL_LIMITER`. In a local
Miniflare run with the configured threshold, each Global route family accepted
300 requests and rejected request 301. A second IP and the Taiwan route still
worked. Removing the limiter returned 503 for Global without accessing KV.
These results cover local behavior only.

## Production preflight

Checked candidate `40eb28a` against Cloudflare on 2026-12-25 between
15:19 and 15:23 UTC. The check read configuration metadata and aggregate
analytics only. It sent no requests to the player API, accessed no KV
keys and did not deploy or roll back the Worker.

- Wrangler and the Workers API agreed that version 2 of
  `ffxiv-tc-profile-api` served 100% of traffic. The enabled workers.dev
  address matched the [client](../../src/lib/syncApi.ts). The live version
  used compatibility date `2025-01-29` and only the `TCSTORE` binding.
  The namespace existed and its ID matched the [candidate](../../worker/wrangler.jsonc).
- The account's `/workers/workers` and `/workers/scripts` endpoints listed
  the same 17 Workers. The check covered their settings and all versions
  serving traffic. None of the five active
  [rate limit bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
  used namespace `1635792732`. This check does not reserve the ID or cover
  unpublished changes. Wrangler 4.61.1 type checking and dry-run packaging
  passed with `TCSTORE` and `GLOBAL_LIMITER` at 300 requests per 60 seconds.
- Cloudflare reported the Standard usage model. Account-wide request,
  CPU and KV operation totals matched the [30-day capacity review](2026-12-25-kv-vs-durable-objects.md#observed-usage).

### Taiwan baseline

Both windows end at the stated time, exclusive. The same production
version handled all observed requests. [Worker Analytics](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/)
groups HTTP responses separately from execution outcomes. Counts can be
sampled and include preflights and missing resources. They cannot measure
how many players successfully synced.

| UTC window | Requests | HTTP 200 | 204 | 404 | 429 | 5xx | Client disconnected | Execution errors |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dec 24 15:00 to Dec 25 15:00 | 359 | 348 | 10 | 0 | 0 | 0 | 1 | 0 |
| Nov 25 00:00 to Dec 25 00:00 | 5,100 | 4,800 | 190 | 100 | 0 | 0 | 10 | 0 |

In the 24-hour window, `TCSTORE` reported 608 reads (73 misses) and
414 successful writes. These totals include the Taiwan rate counter.
The 30-day window had 6,580 reads (810 misses) and 7,250 successful writes.
No KV operation errors appeared. A KV miss and an HTTP 404 can have
different causes. No individual paths or player identifiers were queried.

### Rollback target before the Global release

Wrangler and the deployable versions list confirmed the Taiwan rollback
target `b688bd9a-8f52-47d1-9aeb-8da684c96b1f` before and after this
release. A [Worker rollback](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)
preserves KV records. That version has no Global endpoints, so pair it
with the Taiwan-only site if a rollback becomes necessary. For future
releases, check the current deployment and its eligibility again.

## Production Worker release

At 15:26 UTC on 2026-12-25, Wrangler deployed the Worker from `c48ed93`.
Cloudflare reported version 3, `2500b257-9956-4722-8ec4-d6c9e648f3f3`,
serving 100% of traffic. The live metadata confirmed the original
`TCSTORE`, the same compatibility date and the new `GLOBAL_LIMITER`
in namespace `1635792732` with 300 requests per 60 seconds. Taiwan kept
its existing limiter pending [issue #9](https://github.com/hydai/ff14tc-online-shop/issues/9).

Before pushing the site, the live API passed the following checks.

- Cross-origin preflights accepted profile writes for both stores and
  Global account management.
- Three temporary profiles used previously unused IDs. The untagged
  Taiwan profile and a Global character with the same eight-character ID
  retained their distinct purchases and wishlists after both were saved.
- Linking the two Global profiles exposed the account-wide purchase.
  The check dissolved the group, deleted only its own test profiles and
  confirmed that the test records were absent and sharing was unlinked.
