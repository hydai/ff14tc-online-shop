# FFXIV Online Store data assessment

Phase 1 · 2026-12-25, 17:38–17:43 Taipei · repository revision `8a60fdf`

**Recommendation.** Proceed with a shared storefront and a separate Global data
source. Start with Japanese/JPY and US English/USD. A player can change the
display currency without losing purchases. Keep TC profiles and prices separate.
Use local test fixtures for the refactor until the project confirms a permitted
source for recurring updates and public display.

## What the store provides

I checked the signed-out [US storefront](https://store.finalfantasyxiv.com/ffxivstore/en-us/category/0)
and [Japanese storefront](https://store.finalfantasyxiv.com/ffxivstore/ja-jp/category/0).
The initial category HTML contains placeholders. The browser loads JSON from
`https://api.store.finalfantasyxiv.com/ffxivcatalog/api/`. Direct GET requests
with curl and Node.js returned catalog data without a browser, account, cookies
or API key. These are observed storefront requests. I found no published
third-party API contract, availability guarantee or rate limit.

| Resource under that base | Observed behavior |
| --- | --- |
| `categories?lang=en-us` | Ordered `categories[]`, nested `subCategories[]` and 58 entries in `meta.filters`. The five locales shared category and filter IDs. |
| `products/?lang=en-us&currency=USD&limit=200&offset=0` | All Items page. Each row has `id`, `skuId`, `name`, `thumbnailUrl`, `distributionType`, `currency`, regular and sale prices. Category IDs are absent. |
| Same list with `categoryId=11&subCategoryId=6` | Products for one [mount subcategory](https://store.finalfantasyxiv.com/ffxivstore/en-us/category/11/6). The parent alone also works. |
| Same list with `filters=2` | The [sale page](https://store.finalfantasyxiv.com/ffxivstore/en-us/sale). In both US and JP, the IDs matched the rows with a non-null `salePrice`. |
| `products/1?lang=en-us&currency=USD` | One product with category IDs, included items, quantities, Lodestone links and additional media. All nine sampled responses matched the list prices, identity, scope and category mapping. |

The storefront requested 40 rows per page. Omitting the limit returned 12
rows in the US test. A limit of 200 worked for all six combinations. Each
returned 200, 200, 200, 200 and 45 rows. **`meta.count` is the page size.**
Follow `meta.nextOffset` until it is null. Reject non-advancing offsets,
duplicate IDs, unexpected currencies, nonzero response `status` and incomplete
pages. Keep the last good snapshot on failure. IDs have gaps and the order
does not follow numeric IDs.

## Cross-market results

The six options in the signed-out selector each returned **845 unique products,
845 unique SKUs and 19 sale items**. All 5,070 rows had names and HTTPS thumbnail
URLs. The ID-to-SKU mapping, thumbnail URLs, distribution types and sale ID sets
matched across all six. The three EUR variants had identical numeric prices.
This is a single observation, so future imports must still check for differences.

The example below uses [product 1](https://store.finalfantasyxiv.com/ffxivstore/en-us/product/1),
SKU `MOG-00001`. These are observed prices during a promotion.

| Store language | Currency | Regular → sale, raw integers | Display |
| --- | --- | ---: | ---: |
| `ja-jp` | JPY | 1100 → 770 | ¥1,100 → ¥770 |
| `en-us` | USD | 1000 → 700 | $10.00 → $7.00 |
| `en-gb` | GBP | 575 → 403 | £5.75 → £4.03 |
| `en-gb`, `fr-fr`, `de-de` | EUR | 700 → 490 | €7.00 → €4.90 |

- Use a store-scoped product ID such as `global:1` for ownership. Retain
  `skuId` as a consistency check. French and German each had only 843 distinct
  names. Products 1 and 3 shared a Lodestone item but contained one and five
  units respectively. Neither name nor in-game item identifies a store product.
  No TC-to-Global equivalence was established. Keep the TC product-code and
  image matching rules in [the TC importer](../../scripts/catalog.ts).
- Keep localized names separate from price histories. Offer valid storefront
  pairs for outbound links, independently of the app's UI language. Explicit
  [GBP](https://store.finalfantasyxiv.com/ffxivstore/en-gb/product/1?lang=en-gb&currency=GBP)
  and [EUR](https://store.finalfantasyxiv.com/ffxivstore/en-gb/product/1?lang=en-gb&currency=EUR)
  links opened the same product at different prices while logged out.
  [Account settings](https://store.finalfantasyxiv.com/ffxivstore/en-us/about)
  govern the signed-in region. The player's game data center is a poor default.
- Use `salePrice ?? price` for the current amount and keep the regular price.
  Sum integers per currency, then format JPY with zero decimals and USD, EUR
  and GBP with two. Product 4 legitimately costs zero. The UK example shows
  why the store's rounded price matters. No historical series was present in
  the sampled responses. Start recording changes at the first observation.

## Classification and delivery

The US catalog had 19 main categories. Four had children.

| Category | ID | Subcategories | Products |
| --- | ---: | ---: | ---: |
| Tales of Adventure | 7 | 4 | 28 |
| Mounts | 11 | 4 | 46 |
| Dyes | 9 | 2 | 40 |
| Housing | 12 | 9 | 186 |
| Remaining 15 categories | — | 0 | 545 |
| **Total** | | **19** | **845** |

The 19 US parent lists covered All Items exactly once. The 34 most specific
lists (15 parents without children and 19 subcategories) also covered all 845
IDs exactly once. Each Japanese list matched its US counterpart by ID. This
allows a category map without fetching 845 detail pages. Check both set equality
and uniqueness on each refresh. If regional lists diverge, retain market-specific
availability and investigate unmatched IDs before publishing.
[Additional Services](https://store.finalfantasyxiv.com/ffxivstore/en-us/option)
links out to other services and is outside this count.

At this size, verifying both JP and US independently would take 80 JSON
responses, 40 per market (one category tree, 34 category lists and five
All Items pages). A price-only comparison for those two markets would take ten
pages if the catalog and category mapping stayed unchanged. These estimates
exclude retries and detail checks. The payloads are small enough for static
delivery. When serialized as compact JSON and gzipped locally, the US and JP
product arrays were about 52 and 54 KiB, respectively, before adding history.

| `distributionType` | Count | Observed scope |
| --- | ---: | --- |
| 1 | 44 | Service account. Includes 31 mounts, 12 minions and one bundle. |
| 2 | 801 | Single character. Includes Fantasia. |

The US account-wide labels matched all 44 type-1 rows. Detail pages for
[Vincent](https://store.finalfantasyxiv.com/ffxivstore/en-us/product/1192),
[Shadow Wolf](https://store.finalfantasyxiv.com/ffxivstore/ja-jp/product/933)
and Fantasia corroborated the mapping. Show scope on cards. Share purchases
between characters only when the player explicitly groups them under one
service account. A mount's passenger count says nothing about ownership.

## Local checks and Phase 2 acceptance criteria

I mapped the rows to the current `StoreItem` shape in memory, using one observed
price per product, and ran the existing helpers without writing the TC catalog.

| Check | Observed result | Acceptance criterion |
| --- | --- | --- |
| [Category counts](../../src/lib/catalogStats.ts) and [cards](../../src/components/ItemCard.tsx) | Counts summed to 845 at the main level and 300 at the subcategory level. 545 cards would have an empty subcategory label. | Display the parent name when the subcategory is absent. Keep the category IDs scoped to the store. |
| [Sale summary](../../src/lib/catalogStats.ts) and [price comparisons](../../src/lib/priceUtils.ts) | `getSaleSummary` returned `null` for every first import, even with 19 explicit sale prices. | Show all 19 promotions immediately. Keep historical drops separate. A sale ending must clear the promotion while retaining price history. |
| [Font subset](../../scripts/build-font.ts) | Japanese product and category names needed 260 characters beyond the existing subset input. HarfBuzz found 30 missing even from the pinned source TTF. | Include localized text in font planning and verify Japanese fallback on desktop and mobile. |
| [Profile storage](../../src/lib/profileStore.ts) and [sync](../../worker/src/index.ts) | Static review found plain product IDs and no store or service-account field. | Preserve existing TC records and share codes. Switching currency must preserve ownership and never mix wishlist totals or price histories. |

For a repeat comparison, sort products by numeric ID and hash UTF-8 rows
`id<TAB>skuId<LF>` including the final newline. The SHA-256 digest was
`6a0b7d2eef50e2ac5588f98d538daad74afb9b0536ee35e77de0d84675893573`
for all six variants. Use it to identify this snapshot. Future catalog changes
are expected. ID stability after a promotion ends or a product is relisted
remains untested.

## Before recurring collection or publication

[Square Enix's general terms, section 3](https://www.square-enix-games.com/en_US/documents/tnc)
restrict scraping and unauthorized data collection. The [US store's terms
link](https://secure.square-enix.com/agreement/us/) leads to the
[account terms, section 5(xiv)](https://support.na.square-enix.com/rule.php?id=496&la=1&tag=sqexaccount),
which address monitoring and copying the covered site. The
[FFXIV materials policy](https://support.na.square-enix.com/rule.php?id=5382&la=1&tag=authc)
allows certain community uses of text and images subject to conditions.
I could not establish permission for scheduled catalog extraction, redistribution
or remote image embedding from those documents. Confirm the applicable terms
with Square Enix or use a data feed that grants those rights. Keep this decision
separate from the shared UI and offline data model. No automated refresh, raw
catalog, images or changes to production data are part of this assessment.
