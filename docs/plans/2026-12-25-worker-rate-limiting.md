# Moving profile rate limits off Workers KV

Assessment on 2026-12-25 against `cd408f1`. The two candidate Workers ran
locally with synthetic data. This assessment leaves production unchanged.

**Stage one implementation.** The [Worker configuration](../../worker/wrangler.jsonc)
now declares `GLOBAL_LIMITER` only. The [handler](../../worker/src/index.ts)
keeps Taiwan on KV. Local tests cover both routes together. Confirm the
target namespace before deploying Global.

## Recommendation

Use one Workers Rate Limiting binding for all three Global counters.
Keep Taiwan on its existing code path. The [Workers Paid assessment](2026-12-25-kv-vs-durable-objects.md)
found no cost pressure to move Taiwan or introduce Durable Objects.
[Issue #9](https://github.com/hydai/ff14tc-online-shop/issues/9) tracks
a possible second stage for Taiwan. No change is needed to the website,
character codes, account codes, backup format or player records.

The Worker at `cd408f1` performed a KV read and
write for each allowed request except CORS preflight, including reads of
shared items. It also renewed the counter's 60-second expiry on every
successful increment. This measures time since the last write. For example,
in a sequential test with an in-memory clock, one request every ten seconds
reached 300 after 2,990 seconds. The next request at 3,000 seconds returned
429. At 3,050 seconds the key had expired and the request succeeded.

[KV expiration and concurrent writes](https://developers.cloudflare.com/kv/api/write-key-value-pairs/)
and the [one-write-per-second limit on a single key](https://developers.cloudflare.com/kv/platform/limits/)
make that counter a poor fit for bursts. The example assumes sequential
reads that see the preceding write. Live KV counts can also miss updates.

## Proposed behavior

Retain a threshold of 300 requests per 60 seconds for each scope. The
[Workers Rate Limiting API](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
applies an approximate limit independently at each Cloudflare location.
That suits traffic control here. The threshold cannot enforce a strict
worldwide quota. A change of limiter also starts a fresh counter.

| Route | Binding after both stages | Key passed to `limit({ key })` |
| --- | --- | --- |
| Taiwan `/profiles/{id}` and existing non-Global fallback | `TC_LIMITER` | `ratelimit:{ip}` |
| Global `/global/profiles/{id}` and other Global paths | `GLOBAL_LIMITER` | `global:ratelimit:{ip}` |
| Global `/global/shared/{id}` | `GLOBAL_LIMITER` | `global:shared:ratelimit:{ip}` |
| Global `/global/accounts` | `GLOBAL_LIMITER` | `global:accounts:ratelimit:{ip}` |

Keep the current IP key for the first rollout to avoid changing two policies
at once. Players behind the same network can share an IP, so review 429s
before tightening any threshold. The app has no authenticated user ID.
Keep share codes, admin codes, request bodies and full paths out of counter
keys and diagnostic events.

The following examples belong under `ratelimits` in
[the Worker config](../../worker/wrangler.jsonc). Use only the first entry
in stage one. The two IDs are local examples. Choose unused positive integer
strings in the target Cloudflare account. Reusing an ID and key can share
counters with other Workers. Give test environments their own IDs.

```json
{
  "ratelimits": [
    { "name": "GLOBAL_LIMITER", "namespace_id": "51001", "simple": { "limit": 300, "period": 60 } },
    { "name": "TC_LIMITER", "namespace_id": "51002", "simple": { "limit": 300, "period": 60 } }
  ]
}
```

- Keep `OPTIONS` ahead of the limiter. Reuse the current route classification
  and call exactly one limiter before any player-data operation.
- On `success: false`, keep the existing 429 JSON and CORS headers. If a
  binding is unavailable or throws, return 503 on the affected path and
  record the scope and outcome. Avoid an automatic fallback that could
  send every Global poll back through KV during a service interruption.
- Keep `TCSTORE` bound to the same records. Let old counter keys expire
  after their final write. No key scan, deletion or player migration is needed.

## Local results

Measured KV calls per successful request, shown as reads / writes.
The counts include the actual profile or account operation.

| Request | Baseline | Global first | Both stores |
| --- | ---: | ---: | ---: |
| Taiwan profile GET | 2 / 1 | 2 / 1 | 1 / 0 |
| Taiwan profile PUT | 1 / 2 | 1 / 2 | 0 / 1 |
| Global profile GET | 2 / 1 | 1 / 0 | 1 / 0 |
| Global profile PUT | 1 / 2 | 0 / 1 | 0 / 1 |
| Shared items, unlinked | 2 / 1 | 1 / 0 | 1 / 0 |
| Shared items, two members | 5 / 1 | 4 / 0 | 4 / 0 |
| Shared items, 32 members | 65 / 1 | 64 / 0 | 64 / 0 |
| Create a two-member account | 6 / 4 | 5 / 3 | 5 / 3 |

The [shared item lookup](../../worker/src/accounts.ts) reads a membership
index, the account, then an index and profile for each other member. A
healthy linked group of N members therefore uses 2N key reads per poll
after the switch. The unlinked path reads one index.

For 100 visible tabs making 60 successful polls each, stage one saves
6,000 KV reads and 6,000 writes. The 6,000 Worker requests remain. If every
tab belongs to a two-member group, those polls still use 24,000 KV reads.
The estimate excludes initial loads, refocusing and edits. It describes
demand before any platform quota is exhausted.

The [30-day usage estimate](2026-12-25-kv-vs-durable-objects.md#global-shared-purchases)
uses the account's Workers Paid allowances. At this traffic level, skipping
counter writes leaves more capacity with no expected reduction in KV charges.
[Worker requests and CPU](https://developers.cloudflare.com/workers/platform/pricing/)
still count. Separate counters do not reserve those resources or KV usage
for Taiwan. The [zone's WAF rules](https://developers.cloudflare.com/waf/rate-limiting-rules/)
have separate configuration. The [Workers binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/#monitoring)
has no dashboard usage view. Its account-specific limits remain unverified.

## Verification and rollout

The initial [stable binding](https://developers.cloudflare.com/changelog/post/2025-09-19-ratelimit-workers-ga/)
checks verified `limit({ key })` with Wrangler 4.61.1, Workers types
4.20260130.0 and compatibility date 2025-01-29.
Both temporary configurations passed [binding type generation](https://developers.cloudflare.com/workers/languages/typescript/),
the Worker TypeScript check and [Wrangler dry-run packaging](https://developers.cloudflare.com/workers/wrangler/commands/workers/).
Miniflare 4.20260128.0 ran the bundled handlers with an instrumented in-memory
KV. A separate test set each native threshold to one to verify 429 handling,
independent scopes, preflight, CORS and zero KV work on rejected writes.
Removing the native bindings produced 503 while the first-stage Taiwan
route continued serving its fixture. These checks do not model real edge
locations or guarantee production quota availability.

After upgrading to Wrangler 4.177.0 and Workers types 5.20261223.1, we
regenerated the binding declarations and repeated the type check, dry run
and [Taiwan upgrade test](../../scripts/tcUpgrade.browser.ts). All passed
with the same compatibility date, KV namespace and Global rate limit.

1. Recheck the [production preflight](2026-12-25-global-store-acceptance.md#production-preflight)
   before release. Compare the live Worker name, compatibility date and
   `TCSTORE` namespace with the candidate. Keep the full active version ID
   for rollback. Check every traffic-serving version of each account Worker
   for a `ratelimit` binding with the proposed `namespace_id`, including
   both versions of any split deployment.
2. Run the [Worker tests](../../worker/test/profiles.test.js),
   [account tests](../../worker/test/accounts.test.js) and [browser suite](../../scripts/storefront.browser.ts).
   Repeat the [Taiwan upgrade test](../../scripts/tcUpgrade.browser.ts)
   with synthetic profiles if the candidate changes.
3. Release the Worker before publishing the polling site. Compare HTTP
   429s, 5xx responses, execution errors and KV operations with the
   [Taiwan baseline](2026-12-25-global-store-acceptance.md#taiwan-baseline).
   After Global launches, both stores contribute to these totals. Check
   Taiwan sync independently before attributing a change to one store.
   If reads threaten Taiwan's capacity, reduce Global polling demand.
4. If Taiwan moves later, first verify its legacy eight-character import,
   edit, export and reload flows. Remove KV counter logic and test that
   neither store writes counter keys. Retain the Global-only version as
   the [rollback target](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)
   for this step. A Worker rollback leaves stored records intact. If the
   prior release predates Global endpoints, keep the new site unpublished
   or restore a compatible frontend before reverting that Worker.
