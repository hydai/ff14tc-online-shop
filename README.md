# FFXIV TC Shop List

Browse the Final Fantasy XIV Taiwan Crystal Store and the Japanese and US
Online Store catalogs. Track purchases and plan a wishlist.

## Features

- Choose Taiwan or Global at `/` and switch stores from the character menu
- Set the Global interface and product languages independently of the pricing region
- Search by Traditional Chinese, Japanese or English product name in either Global region
- Filter by hierarchical main/sub-category navigation
- Track purchased items with persistent local storage
- View purchase progress with a visual progress bar
- Switch between JPY and USD while retaining Global purchases, wishlist and filters
- Manage separate characters, share codes and JSON backups for Taiwan and Global
- Group Global characters locally or sync account-wide purchases across devices
- Filter Global products by delivery scope
- See the delivery scope, regular price and any quoted sale price on Global products
- Compare JP and US prices and wishlist totals with an optional USD to JPY estimate

## Tech Stack

- [Next.js](https://nextjs.org/) 16 (App Router, static export)
- [React](https://react.dev/) 19
- [TypeScript](https://www.typescriptlang.org/) 5
- [Tailwind CSS](https://tailwindcss.com/) 4
- [Playwright](https://playwright.dev/) (web scraping)

## Getting Started

### Prerequisites

- Node.js 26 LTS and npm. Local development, CI and the Pages build share the
  version in [`.nvmrc`](.nvmrc). If you use nvm, run `nvm install` from the
  repository root to install and select that version.

### Installation

```bash
npm ci
```

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

`npm run dev` first runs `scripts/build-font.ts`, which:

- downloads Noto Sans TC (11.9 MB, pinned to a [google/fonts](https://github.com/google/fonts) commit and checked by SHA-256) into `node_modules/.cache/noto-sans-tc/`, unless it is already cached there
- cuts it to the characters the site uses, as the git-ignored `src/app/fonts/noto-sans-tc.woff2`

The first run needs network access; later runs reuse the cached download.

### Production Build

```bash
npm run build
```

`npm run build` first runs `scripts/build-font.ts` (see [Development](#development)), then generates a static export in the `out/` directory, ready for deployment to any static hosting service.

## Updating the catalogs

### Taiwan

To fetch the latest items from the official FFXIV TW crystal store:

```bash
# Install Playwright browsers (first time only)
npx playwright install chromium

# Run the crawler
npm run crawl
```

The crawler outputs item data to `data/items.json`.

### Global

The project uses the Japanese/JPY and US English/USD catalog JSON. Run a
single manual refresh at most once per month from an up-to-date checkout.

```bash
npm run crawl:global
```

The command reads the timestamp in `data/global.json` and skips network access
until the same UTC day and time next month, capped at the end of that month.
Only one update can run in a checkout. Builds, tests and page visits never call
the catalog API. There is no scheduled job.

The importer reads each category tree, follows All Items pagination and joins
the leaf listings by product ID. It sends one request at a time with a one-second
pause between requests. It never fetches individual detail pages or image files.
Both regions must pass validation before the combined file replaces the previous
snapshot. Check any regional differences, review the diff, run `npm test` and
`npm run build`, then commit the snapshot. A failed import leaves the previous
file in place. Investigate the cause before retrying.

`npm run crawl:global` also rebuilds `worker/src/account-products.json` from
the saved catalogs. Commit this list with any snapshot changes. Run
`npm run account:products` to regenerate just the list offline. The Worker
uses these IDs to share only products marked for account-wide delivery.

The browser lazy-loads official thumbnails directly from `file.ffxiv.com.tw`
or `onlinestore-img.finalfantasyxiv.com`. The repository stores URLs only.
Prices and availability can change between snapshots. Each product links
to the official store in the selected region.

### Taiwan and Global product names

The [trilingual CSV](docs/product-mapping.csv) lists the reviewed Taiwan
products alongside their Japanese and English names. The
[ID pairs](data/product-mapping.json) link a full Taiwan `item.id` to one
Global product ID shared by Japan and the US. A sale can change the Taiwan
listing URL, and different products can share a short code such as `P0003`.
The home page includes the Taiwan catalog. Opening Global loads the regional
catalogs and matches reviewed Traditional Chinese names by Global ID.
Prices, purchases, wishlists, characters and share codes stay with their
original store.

After refreshing either catalog, run `npm run mapping:report` to regenerate
the CSV offline and list new Taiwan IDs. Compare all three names, category,
edition, bundle contents and quantity before adding a pair. Record uncertain
matches or missing singles in the [review queue](data/product-mapping-review.json)
with candidate IDs and a reason. Leave the candidate list empty when there
is no suitable listing. Only confirmed pairs fill the translation columns.
After editing either JSON file, regenerate the CSV, inspect the diff and
run `npm test`. Commit the mapping, review queue and report together.

## Global language and prices

In the Global character menu, **介面語言** controls the interface and category
labels. The first visit uses the welcome screen's language. Existing browsers
can still use `ffxiv-global-language` as their interface preference.
**商品語言** controls product names. Names follow the pricing region by default,
Japanese for Japan and English for the US. Once you choose a product
language, it stays selected across regions. The browser saves the two
choices in `ffxiv-global-ui-language` and `ffxiv-global-product-language`.

Both menus offer Traditional Chinese, Japanese and English. Traditional
Chinese uses reviewed Taiwan names and [translated Global categories](src/lib/globalCategories.ts).
Missing translations keep the selected region's original name. Changing
either language preserves prices, links, filters and the active character.

Search matches all three languages in either region, regardless of the
display language. It ignores case and character width. For example,
`幻想藥`, `幻想薬` and `Fantasia` each find the single phial and both packs.

Turn on **跨區比價** (Compare prices) to see both official listings on each
card. In Traditional Chinese, a matched name appears above the Japanese and
English listings. The selected store determines the product list and sale filters.
The comparison uses the same product ID and SKU across the two stores.
The wishlist summary includes the whole active wishlist, even while filtering.
It reports missing quotes separately and counts zero-priced items as listed.

The optional rate field takes yen per US dollar with up to four decimal
places. It applies only to the current view. Estimates exclude fees and round
to the nearest yen after adding up US cents. No exchange rate is fetched or
saved. Prices and regional availability come from the monthly catalog.

## Store selection and profiles

Both stores open at `/`. On a first visit, the browser's preferred supported
language sets the welcome screen language. You can change it before choosing
**繁中服** (Taiwan) or **國際服** (Global). Taiwan always uses Traditional Chinese.
The site waits for a choice before loading profiles or starting sync.
The character menu at the top right lets you switch at any time.

The browser remembers the last choice in `ffxiv-store`. Without a saved
choice, existing Taiwan profiles or legacy lists open Taiwan directly.
Browsers with only Global data open Global. If storage is blocked, the
selection lasts for the current visit.

Global defaults to Japan. **計價地區** switches between Japan (JPY) and the
US (USD) and saves the region in `ffxiv-global-region`. Both regions share
the same characters, purchases and wishlists. Prices, totals and official
links follow the selected region. The header shows the catalog update
time in Taipei time (UTC+8).

| Store | Local storage | Share code | Worker endpoint | KV key |
| --- | --- | --- | --- | --- |
| Taiwan | `ffxiv-tc-profiles` | `Abcd1234` | `/profiles/Abcd1234` | `profile:Abcd1234` |
| Global | `ffxiv-global-profiles` | `G-Abcd1234` | `/global/profiles/Abcd1234` | `global:profile:Abcd1234` |

The two example codes identify independent profiles. Taiwan retains its
original IDs and accepts untagged JSON backups. Global profiles include
`"store": "global"` and use `global:` item IDs. Import a share code or JSON
file from the matching store's character panel. Anyone with a share code
can read and edit that character. Removing it from the panel removes the
local copy only.

### Global service account groups

Open the character panel and expand **服務帳號群組** (Service account group).
Check the other characters on the same service account as the active one.
Groups start on this browser only. The `ffxiv-global-account-groups` key
contains character IDs. Uncheck a member, remove a local character or
choose **解除群組** to change local grouping.

Shared items count toward progress and **Hide purchased**. Change a purchase
on the character that recorded it. If multiple characters recorded a purchase,
it stays shared until the last mark is cleared. A character's purchases,
wishlist and JSON backup always contain only their own records.

#### Optional cloud sync

1. Sync the characters individually first. A migrated private list must be
   explicitly enabled. Select **啟用群組同步** (Sync this group) to move the
   group to the cloud. A single character can start a group too.
2. Copy the **帳號管理碼** (account admin code) somewhere private. This is
   a group in this checklist. No Square Enix login is involved.
3. On another device, choose the code that grants the access you want.

| Code | What the receiving browser can do |
| --- | --- |
| `G-` and 8 characters | Import and edit one character. See shared item IDs without learning who bought them, their codes or their personal lists. |
| `A-` and 24 characters | In **服務帳號群組**, enter the admin code and choose **匯入帳號**. Import and edit every member, link or unlink characters, or disband the group. |

Each character can belong to one cloud account, with up to 32 members.
Anyone with the admin code can access the entire group. Browsers that enable
or import the account remember the code separately in
`ffxiv-global-cloud-accounts`. **忘記本機管理碼** removes the saved admin
code. It leaves the imported characters on the device. A character code
cannot recover a lost admin code.

Setup saves the admin code before it contacts the Worker. If the browser
cannot save it, the group stays local. If setup is interrupted after the
request was sent, reopen the group and choose **重新匯入所有角色** to
check whether the account was created.

Removing a local character leaves cloud membership intact. Use **解除連結**
to end sharing for one member or **解散雲端群組** to invalidate the admin
code and end sharing for everyone. Neither operation erases individual
records or revokes character codes already imported on other devices.
Choose **重新匯入所有角色** to update the saved member list on another
admin device.

For a synced Global character, the visible page checks shared items every
minute, even if another device has yet to link that character. It pauses in
the background or offline, then checks again when the page becomes visible
or reconnects. Select a character, refocus the page or choose **更新共用商品**
to check immediately. These reads never upload a character or a private list.
[Workers KV](https://developers.cloudflare.com/kv/concepts/how-kv-works/)
can take a minute or longer to propagate changes. If another device shows
older results, refresh later. Avoid editing membership simultaneously
on multiple devices because KV updates across keys are not atomic.

### Taiwan compatibility

The Taiwan site reads and writes the original version 1 save. Existing users
can keep their characters, item IDs and share codes without conversion. The
older `ffxiv-tc-purchased` and `ffxiv-tc-wishlist` keys are read only when
there is no profile store and are left intact. A damaged save stays untouched.

Opening Taiwan, switching characters or refocusing the tab can pull a newer
cloud copy. A missing or older remote copy never triggers a background upload
on its own. Changes still sync automatically. An unsynced character can use
**同步此角色** in the character panel to check the remote version and retry.
JSON restores also check the cloud version before uploading.

The old local editor accepted names over 50 characters and some JSON backups
have empty names or custom IDs. These characters remain editable and exportable
locally. With a valid eight-character code, renaming the character to a valid
name enables sync. A custom ID that cannot serve as a code stays local.

### Global migration and deployment

New characters sync automatically. On first use, the browser migrates the
previous `ffxiv-global-list-v1` list to a local Global character. The original
list remains intact. That character stays local until the player selects
**啟用雲端同步** in its panel. When storage is unavailable or unreadable,
export a JSON backup before leaving the page.

Deploy the updated Worker before publishing the static site. All endpoints
use the existing `TCSTORE` binding for player data. No existing keys need to move.
A missing Global endpoint never redirects a save to the Taiwan endpoint.

The Global client reads `GET /global/shared/{characterId}` independently of
the character timestamp. Only the link status and shared product IDs are
returned. Management uses `POST /global/accounts` with the code in the
JSON body. KV stores the member list under `global:account:{digest}` and a
reverse index under `global:membership:{characterId}`. Both directions
must agree before access. Existing profile keys and backups stay unchanged.

### Worker rate limits

Taiwan keeps its original KV counter and expiry. Global uses the native
[Workers Rate Limiting API](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
through `GLOBAL_LIMITER`. Profiles, shared items and account management each
have a separate per-IP threshold of 300 requests per 60 seconds per Cloudflare
location. The native limit is approximate. Global requests never read or
write KV rate counters. Preflight requests skip both limiters.

A denied request returns 429. If the native binding is unavailable, Global
returns 503 before accessing player data. The `global_rate_limit` events
record only the route family and outcome. Neither case changes Taiwan's
limiter. See the [rollout plan](docs/plans/2026-12-25-worker-rate-limiting.md)
for capacity checks and rollback. The [KV and Durable Objects comparison](docs/plans/2026-12-25-kv-vs-durable-objects.md)
records why both stores keep player data in KV.

Run these checks from the repository root after installing Worker dependencies
with `npm ci --prefix worker`. After changing bindings, regenerate the checked-in
declarations with `npm run types --prefix worker`.

```bash
npm run typecheck --prefix worker
npm run deploy --prefix worker -- --dry-run
```

Before deploying, repeat the [production preflight](docs/plans/2026-12-25-global-store-acceptance.md#production-preflight).
Confirm that no other Worker uses limiter namespace `1635792732`. Use
independent IDs for other environments.

## Catalogs and offline tests

`createGlobalCatalog` accepts an in-memory snapshot for one language and
currency. Each product needs its category membership resolved before import.
Global IDs use `global:<product ID>` across currencies. Store prices in integer
minor units and pass a previous catalog of the same currency to retain history.
An explicit sale price takes effect on the first observation.

Run `npm test` to check the saved catalogs, localized labels, price comparisons,
profile migrations, synchronization and Worker routes. Importer tests use invented responses based on
`scripts/fixtures/globalCatalog.ts`. Worker tests use in-memory KV and limiter
substitutes.

After `npm run build`, run `npm run test:storefront` with Playwright Chromium
installed, or set `PLAYWRIGHT_CHANNEL=chrome` to use installed Chrome. The tests
load the static export locally and intercept image and profile requests. They
cover the multilingual welcome screen, stored choices, independent language
settings, existing Taiwan saves, JSON backups, eight-character codes, search,
filters and store isolation. The cross-store test runs the Worker with
two characters that share the same eight-character ID. It enables a Global
group, switches back to Taiwan, advances the clock and checks that only
the Taiwan API is contacted. A fresh browser then imports the edited Taiwan
character and exports its original backup format. Both pull requests and
Pages builds run the unit and browser suites. A failure stops Pages before
the artifact upload.

### Rehearse a Worker upgrade with the previous Taiwan site

Run `npm run test:tc-upgrade` locally after `npm run build` and
`npm ci --prefix worker`. Use the same Playwright browser as above. The
[upgrade test](scripts/tcUpgrade.browser.ts) needs Git history containing
`cdc5962`, the Taiwan-only Pages release, and `tar`. It builds that release
in a temporary directory, keeps its tab open and switches from the old
Worker handler to the current one. Both handlers share temporary local
KV. Browser requests are intercepted and remote bindings are disabled.
See the [acceptance record](docs/plans/2026-12-25-global-store-acceptance.md#taiwan-worker-upgrade)
for the scenarios and limits of this check.

## Project Structure

```
src/
  app/           # Next.js App Router pages and layout
  components/    # React UI components
  hooks/         # Custom React hooks (purchase tracking)
  lib/           # Data access layer
  types/         # TypeScript type definitions
scripts/
  crawl.ts       # Taiwan store crawler
  crawl-global.ts # Monthly JP/US importer
  build-font.ts  # Downloads Noto Sans TC and cuts it to the characters the site uses
data/
  items.json     # Taiwan catalog
  global.json    # Japanese and US catalogs with separate price histories
```

## License

The source code of this project is licensed under the [Apache License 2.0](LICENSE).

The site's font, Noto Sans TC, is licensed under the SIL Open Font License 1.1. The license text is in [`scripts/fonts/NotoSansTC-OFL.txt`](scripts/fonts/NotoSansTC-OFL.txt).

All game content, including but not limited to item names, descriptions, images, and other materials are the property of their respective owners:

> FINAL FANTASY XIV © SQUARE ENIX
> Published by USERJOY Technology Co., Ltd.
> Jointly Published by NADA HOLDINGS

FINAL FANTASY is a registered trademark of Square Enix Holdings Co., Ltd. This project is not affiliated with or endorsed by Square Enix, USERJOY Technology, or NADA HOLDINGS.
