# FFXIV TC Shop List

A web application for browsing the Final Fantasy XIV Taiwan Crystal Store and tracking purchased items.

## Features

- Browse all crystal store items organized by main and sub-categories
- Search items by name (supports Chinese characters)
- Filter by hierarchical main/sub-category navigation
- Track purchased items with persistent local storage
- View purchase progress with a visual progress bar
- Crawl the official FFXIV TW store to update the product database

## Tech Stack

- [Next.js](https://nextjs.org/) 16 (App Router, static export)
- [React](https://react.dev/) 19
- [TypeScript](https://www.typescriptlang.org/) 5
- [Tailwind CSS](https://tailwindcss.com/) 4
- [Playwright](https://playwright.dev/) (web scraping)

## Getting Started

### Prerequisites

- Node.js 20+
- npm

### Installation

```bash
npm install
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

## Data Crawling

To fetch the latest items from the official FFXIV TW crystal store:

```bash
# Install Playwright browsers (first time only)
npx playwright install chromium

# Run the crawler
npm run crawl
```

The crawler outputs item data to `data/items.json`.

## Catalogs and offline tests

The public page loads only the Taiwan catalog. `createTcCatalog` reads the existing
export and keeps product IDs, price history and profile share codes compatible
with existing saves. The shared `Storefront` receives a catalog, saved item IDs
and toggle handlers. The page owns storage and synchronization.

`createGlobalCatalog` accepts an in-memory snapshot for one language and
currency. Each product needs its category membership resolved before import.
Global IDs use `global:<product ID>` across currencies. Store prices in integer
minor units and pass a previous catalog of the same currency to retain history.
An explicit sale price takes effect on the first observation.

Run `npm test` to exercise both catalogs, including the Japanese/JPY and
English/USD examples in `scripts/fixtures/globalCatalog.ts`. The examples use
invented products and local images. No Global data is fetched or published.

## Project Structure

```
src/
  app/           # Next.js App Router pages and layout
  components/    # React UI components
  hooks/         # Custom React hooks (purchase tracking)
  lib/           # Data access layer
  types/         # TypeScript type definitions
scripts/
  crawl.ts       # Store crawler script
  build-font.ts  # Downloads Noto Sans TC and cuts it to the characters the site uses
data/
  items.json     # Pre-crawled product data
```

## License

The source code of this project is licensed under the [Apache License 2.0](LICENSE).

The site's font, Noto Sans TC, is licensed under the SIL Open Font License 1.1. The license text is in [`scripts/fonts/NotoSansTC-OFL.txt`](scripts/fonts/NotoSansTC-OFL.txt).

All game content, including but not limited to item names, descriptions, images, and other materials are the property of their respective owners:

> FINAL FANTASY XIV © SQUARE ENIX
> Published by USERJOY Technology Co., Ltd.
> Jointly Published by NADA HOLDINGS

FINAL FANTASY is a registered trademark of Square Enix Holdings Co., Ltd. This project is not affiliated with or endorsed by Square Enix, USERJOY Technology, or NADA HOLDINGS.
