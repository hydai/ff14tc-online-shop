import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeCrawl, parseItemsFromHtml, type CrawledItem, type OldStoreItem } from "./catalog";

const EARLIER = "2026-01-30T12:38:54.228Z";
const CRAWLED_AT = "2026-12-17T15:58:32.083Z";

// Real records from the store: F0058 伊塞勒套裝 and its 七折 re-listing (2026-12).
const ISERLE: OldStoreItem = {
  id: "F0058_260112172739",
  name: "伊塞勒套裝",
  price: 360,
  imageUrl: "https://file.ffxiv.com.tw/store/shop/F0058_260112172739_260112172740266.jpg",
  detailUrl: "https://www.ffxiv.com.tw/web/store/product_detail.aspx?id=F0058_260112172739",
  promotion: false,
  mainCategoryId: "1",
  mainCategoryName: "外觀與造型",
  subCategoryId: "2",
  subCategoryName: "時尚美學",
  priceHistory: [{ price: 360, date: EARLIER }],
};

const ISERLE_SALE: CrawledItem = {
  id: "F0058_2611091450545235c34",
  name: "伊塞勒套裝",
  price: 252,
  originalPrice: 360,
  imageUrl: "https://file.ffxiv.com.tw/store/shop/F0058_260112172739_260112172740266.jpg",
  detailUrl: "https://www.ffxiv.com.tw/web/store/product_detail.aspx?id=F0058_2611091450545235c34",
  promotion: true,
  mainCategoryId: "1",
  mainCategoryName: "外觀與造型",
  subCategoryId: "2",
  subCategoryName: "時尚美學",
};

function listingOf(item: OldStoreItem, changes: Partial<CrawledItem> = {}): CrawledItem {
  return {
    id: item.id,
    name: item.name,
    price: item.price,
    imageUrl: item.imageUrl,
    detailUrl: item.detailUrl,
    promotion: item.promotion,
    mainCategoryId: item.mainCategoryId,
    mainCategoryName: item.mainCategoryName,
    subCategoryId: item.subCategoryId,
    subCategoryName: item.subCategoryName,
    ...changes,
  };
}

function existing(...items: OldStoreItem[]): Map<string, OldStoreItem> {
  return new Map(items.map((i) => [i.id, i]));
}

test("parses a regular listing", () => {
  const html =
    '<div Class="item"><a href = "product_detail.aspx?id=P0038_261106135041" ><div class="pic"><img src="https://file.ffxiv.com.tw/store/shop/P0038_261106135041_261106135041516.jpg" alt="商品名稱"></div><div Class="product_detail"><div Class="promotion"><span class="red"></span></div><div Class="name"><h3> 迷你羅莎</h3> </div><div Class="price"><span> 210</span></div></div></a></div>';
  assert.deepEqual(parseItemsFromHtml(html), [
    {
      id: "P0038_261106135041",
      name: "迷你羅莎",
      price: 210,
      imageUrl: "https://file.ffxiv.com.tw/store/shop/P0038_261106135041_261106135041516.jpg",
      detailUrl: "https://www.ffxiv.com.tw/web/store/product_detail.aspx?id=P0038_261106135041",
      promotion: false,
    },
  ]);
});

test("parses the sale price and the original price of a 七折 listing", () => {
  const html =
    '<div Class="item"><a href = "product_detail.aspx?id=D0040_26110914375296704c7" ><div class="pic"><img src="https://file.ffxiv.com.tw/store/shop/C0046_250605104001_250605104001494.jpg" alt="商品名稱"></div><div Class="product_detail"><div Class="promotion"><span class="red">七折商品</span></div><div Class="name"><h3> EX黑暗棕染劑10入組</h3> </div><div Class="price"><span> 158</span><span class="original_price"> 225</span></div></div></a></div>';
  assert.deepEqual(parseItemsFromHtml(html), [
    {
      id: "D0040_26110914375296704c7",
      name: "EX黑暗棕染劑10入組",
      price: 158,
      originalPrice: 225,
      imageUrl: "https://file.ffxiv.com.tw/store/shop/C0046_250605104001_250605104001494.jpg",
      detailUrl: "https://www.ffxiv.com.tw/web/store/product_detail.aspx?id=D0040_26110914375296704c7",
      promotion: true,
    },
  ]);
});

test("records a price change at the front of the history", () => {
  const { items } = mergeCrawl([listingOf(ISERLE, { price: 300 })], existing(ISERLE), CRAWLED_AT);
  assert.deepEqual(items[0].priceHistory, [
    { price: 300, date: CRAWLED_AT },
    { price: 360, date: EARLIER },
  ]);
});

test("keeps the history when the price is unchanged", () => {
  const { items } = mergeCrawl([listingOf(ISERLE)], existing(ISERLE), CRAWLED_AT);
  assert.deepEqual(items[0].priceHistory, [{ price: 360, date: EARLIER }]);
});

test("keeps the existing name when the store renames an item", () => {
  const { items } = mergeCrawl([listingOf(ISERLE, { name: "新伊塞勒套裝" })], existing(ISERLE), CRAWLED_AT);
  assert.equal(items[0].name, "伊塞勒套裝");
});

test("starts the history of a new item at the crawl date", () => {
  const whale = listingOf({ ...ISERLE, id: "M0056_261106111126", name: "真月魔導鯨", price: 1260 });
  const { items } = mergeCrawl([whale], existing(), CRAWLED_AT);
  assert.deepEqual(items[0].priceHistory, [{ price: 1260, date: CRAWLED_AT }]);
});

test("keeps an item that is no longer on the store", () => {
  const { items, preserved } = mergeCrawl([], existing(ISERLE), CRAWLED_AT);
  assert.deepEqual(
    items.map((i) => [i.id, i.price]),
    [["F0058_260112172739", 360]]
  );
  assert.deepEqual(
    preserved.map((i) => i.id),
    ["F0058_260112172739"]
  );
});

test("merges a sale re-listing into the item it replaces", () => {
  const { items, preserved } = mergeCrawl([ISERLE_SALE], existing(ISERLE), CRAWLED_AT);
  assert.deepEqual(items, [
    {
      id: "F0058_260112172739",
      name: "伊塞勒套裝",
      price: 252,
      imageUrl: "https://file.ffxiv.com.tw/store/shop/F0058_260112172739_260112172740266.jpg",
      detailUrl: "https://www.ffxiv.com.tw/web/store/product_detail.aspx?id=F0058_2611091450545235c34",
      promotion: true,
      mainCategoryId: "1",
      mainCategoryName: "外觀與造型",
      subCategoryId: "2",
      subCategoryName: "時尚美學",
      priceHistory: [
        { price: 252, date: CRAWLED_AT },
        { price: 360, date: EARLIER },
      ],
    },
  ]);
  assert.deepEqual(preserved, []);
});

test("matches re-listings of items sharing a product code by their image", () => {
  // The store uses M0011 for two different mounts.
  const mount = { promotion: false, mainCategoryId: "3", mainCategoryName: "移動與夥伴", subCategoryId: "1", subCategoryName: "坐騎" };
  const wagon: OldStoreItem = {
    ...mount,
    id: "M0011_250611000124",
    name: "陸行鳥篷車",
    price: 1080,
    imageUrl: "https://file.ffxiv.com.tw/store/shop/M0009_250605165332_250605165333636.jpg",
    detailUrl: "https://www.ffxiv.com.tw/web/store/product_detail.aspx?id=M0011_250611000124",
    priceHistory: [{ price: 1080, date: EARLIER }],
  };
  const carbuncle: OldStoreItem = {
    ...mount,
    id: "M0011_250611000121",
    name: "卡邦庫爾 紅電氣石",
    price: 720,
    imageUrl: "https://file.ffxiv.com.tw/store/shop/M0008_250605110439_250605110440841.jpg",
    detailUrl: "https://www.ffxiv.com.tw/web/store/product_detail.aspx?id=M0011_250611000121",
    priceHistory: [{ price: 720, date: EARLIER }],
  };
  const carbuncleSale = listingOf(carbuncle, {
    id: "M0011_2611091118427354a36",
    name: "卡邦庫爾-紅電氣石",
    price: 504,
    originalPrice: 720,
    promotion: true,
  });
  const wagonSale = listingOf(wagon, { id: "M0011_2611091118427350414", price: 756, originalPrice: 1080, promotion: true });

  const { items } = mergeCrawl([carbuncleSale, wagonSale], existing(wagon, carbuncle), CRAWLED_AT);
  assert.deepEqual(
    items.map((i) => [i.id, i.name, i.price]),
    [
      ["M0011_250611000121", "卡邦庫爾 紅電氣石", 504],
      ["M0011_250611000124", "陸行鳥篷車", 756],
    ]
  );
});

test("keeps the history unchanged on a later crawl during the same sale", () => {
  const onSale: OldStoreItem = {
    ...ISERLE,
    price: 252,
    promotion: true,
    detailUrl: ISERLE_SALE.detailUrl,
    priceHistory: [
      { price: 252, date: CRAWLED_AT },
      { price: 360, date: EARLIER },
    ],
  };
  const { items } = mergeCrawl([ISERLE_SALE], existing(onSale), "2026-12-24T04:00:00.000Z");
  assert.deepEqual(
    items.map((i) => [i.id, i.priceHistory]),
    [
      [
        "F0058_260112172739",
        [
          { price: 252, date: CRAWLED_AT },
          { price: 360, date: EARLIER },
        ],
      ],
    ]
  );
});

test("keeps a listing separate when its original price is not a known price of the item", () => {
  const { items, warnings } = mergeCrawl([{ ...ISERLE_SALE, originalPrice: 450 }], existing(ISERLE), CRAWLED_AT);
  assert.deepEqual(
    items.map((i) => i.id),
    ["F0058_2611091450545235c34", "F0058_260112172739"]
  );
  assert.equal(warnings.length, 1);
});

test("keeps a listing separate when it matches two missing items", () => {
  const lookalike: OldStoreItem = { ...ISERLE, id: "F0058_250611000058" };
  const { items, warnings } = mergeCrawl([ISERLE_SALE], existing(ISERLE, lookalike), CRAWLED_AT);
  assert.deepEqual(
    items.map((i) => i.id),
    ["F0058_2611091450545235c34", "F0058_260112172739", "F0058_250611000058"]
  );
  assert.equal(warnings.length, 1);
});

test("keeps listings separate when two of them match the same item", () => {
  const twin = { ...ISERLE_SALE, id: "F0058_2611091450545239f00" };
  const { items, warnings } = mergeCrawl([ISERLE_SALE, twin], existing(ISERLE), CRAWLED_AT);
  assert.deepEqual(
    items.map((i) => i.id),
    ["F0058_2611091450545235c34", "F0058_2611091450545239f00", "F0058_260112172739"]
  );
  assert.equal(warnings.length, 1);
});

test("does not take over an item that is still listed under its own ID", () => {
  const { items } = mergeCrawl([listingOf(ISERLE), ISERLE_SALE], existing(ISERLE), CRAWLED_AT);
  assert.deepEqual(
    items.map((i) => [i.id, i.price]),
    [
      ["F0058_260112172739", 360],
      ["F0058_2611091450545235c34", 252],
    ]
  );
});
