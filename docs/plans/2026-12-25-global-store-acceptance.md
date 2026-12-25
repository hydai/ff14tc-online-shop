# Global storefront acceptance, 2026-12-25

The local release candidate passed the checks below. Production still serves
the previous Worker. No deployment or catalog refresh was part of this check.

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

## Worker and release order

Wrangler's dry run included both `TCSTORE` and `GLOBAL_LIMITER`. In a local
Miniflare run with the configured threshold, each Global route family accepted
300 requests and rejected request 301. A second IP and the Taiwan route still
worked. Removing the limiter returned 503 for Global without accessing KV.
These results cover local behavior only.

Read-only deployment metadata confirmed that the active Worker used the
expected `TCSTORE` namespace and compatibility date. Before release, check
account-wide limiter namespace usage, available capacity, Taiwan sync metrics
and the rollback version again. Follow the [rollout plan](2026-12-25-worker-rate-limiting.md)
and deploy the Worker before pushing the Pages site to `master`. Leave the
Taiwan limiter unchanged pending [issue #9](https://github.com/hydai/ff14tc-online-shop/issues/9).
