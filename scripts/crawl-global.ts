import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { refreshCatalogs } from "./globalStore";

const base = "https://api.store.finalfantasyxiv.com/ffxivcatalog/api/";

async function main() {
  let requests = 0;
  const result = await refreshCatalogs(join(process.cwd(), "data/global.json"), async (path) => {
    if (requests > 0) await delay(1000);
    console.log(`[${++requests}] ${path}`);
    const response = await fetch(base + path, { redirect: "error", signal: AbortSignal.timeout(25_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${path}`);
    return response.json();
  });

  if (!result.catalogs) {
    console.log(`Already refreshed. Next Global update on or after ${result.skippedUntil}`);
    return;
  }
  for (const catalog of Object.values(result.catalogs)) {
    const sales = catalog.items.filter((item) => item.promotion).length;
    console.log(`${catalog.market.currency}: ${catalog.items.length} items, ${sales} on sale`);
  }
}

main().catch((error) => {
  console.error("Global update failed. No catalog replaced.", error);
  process.exitCode = 1;
});
