import type { MainCategory } from "./items";

// UI translations for the Global category tree. Taiwan has different IDs
// and groups products differently. Subcategory IDs are scoped to their parent.
export const traditionalCategories: MainCategory[] = [
  { id: "21", name: "優惠套組", subCategories: [] },
  { id: "6", name: "幻想藥水", subCategories: [] },
  {
    id: "7", name: "冒險錄", subCategories: [
      { id: "1", name: "主線進度" },
      { id: "2", name: "職業冒險錄" },
      { id: "3", name: "僱員冒險錄" },
      { id: "23", name: "黃金冒險錄" },
    ],
  },
  { id: "1", name: "服裝套組", subCategories: [] },
  { id: "22", name: "髮型樣式", subCategories: [] },
  {
    id: "11", name: "坐騎", subCategories: [
      { id: "6", name: "單人坐騎" },
      { id: "7", name: "雙人坐騎" },
      { id: "8", name: "四人坐騎" },
      { id: "22", name: "八人坐騎" },
    ],
  },
  { id: "10", name: "情感動作", subCategories: [] },
  { id: "8", name: "永結同心", subCategories: [] },
  {
    id: "9", name: "染劑", subCategories: [
      { id: "4", name: "單入" },
      { id: "5", name: "10 入組" },
    ],
  },
  { id: "2", name: "武器", subCategories: [] },
  { id: "5", name: "工具", subCategories: [] },
  { id: "3", name: "防具", subCategories: [] },
  { id: "4", name: "飾品", subCategories: [] },
  { id: "14", name: "迷你寵物", subCategories: [] },
  { id: "15", name: "陸行鳥裝備", subCategories: [] },
  { id: "13", name: "管弦樂譜", subCategories: [] },
  {
    id: "12", name: "房屋裝潢", subCategories: [
      { id: "21", name: "家具套組" },
      { id: "9", name: "室內家具" },
      { id: "10", name: "桌臺" },
      { id: "11", name: "桌上用品" },
      { id: "12", name: "壁掛裝飾" },
      { id: "14", name: "內牆" },
      { id: "15", name: "吊燈" },
      { id: "16", name: "地板" },
      { id: "17", name: "庭具" },
    ],
  },
  { id: "16", name: "臉部彩繪", subCategories: [] },
  { id: "20", name: "時尚配件", subCategories: [] },
];
