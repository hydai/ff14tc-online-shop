import { accountEn } from "./en";
import { accountJa } from "./ja";

const accountZh = {
  cloud: "已連結雲端", source: "同帳號角色",
  enable: "啟用群組同步", enableNote: "啟用後，在其他瀏覽器匯入其中一個角色，就可看到帳號共用商品。",
  syncFirst: "請先為所有角色啟用同步，全部上傳後再試一次。",
  linked: "已套用帳號共用商品。請輸入帳號管理碼來管理群組。",
  stale: "雲端尚未顯示此角色的連結。請稍後更新，或重新匯入帳號。",
  pending: "上次啟用時同步中斷。請重新匯入所有角色。找不到帳號時，請稍後再試。",
  storageFailed: "無法儲存管理碼，尚未啟用群組同步。",
  code: "帳號管理碼", open: "匯入帳號", reload: "重新匯入所有角色",
  warning: "知道管理碼的人可查看和修改所有角色。請備份管理碼，勿公開分享。只有啟用或匯入帳號的瀏覽器會儲存管理碼。",
  reveal: "顯示管理碼", conceal: "隱藏管理碼", copy: "複製管理碼",
  forget: "忘記本機管理碼", confirmForget: "請先備份管理碼。角色資料會保留，下次管理帳號時要重新輸入管理碼。確定忘記？",
  add: "連結角色", remove: "解除連結", removed: "已移除本機角色",
  confirmRemove: (name: string) => `解除「${name}」的帳號連結？個人紀錄會保留。`,
  dissolve: "解散雲端群組", confirmDissolve: "解散後，所有角色不再共用商品，管理碼將無法再使用。個人紀錄會保留。確定解散？",
  notFound: "找不到帳號，請重新輸入管理碼或稍後再試。",
  conflict: "角色已連結或群組已變更，請重新匯入帳號。",
  rateLimited: "操作過於頻繁，請稍後再試。",
  failed: "無法讀取雲端變更，請稍後重新匯入帳號。",
  readFailed: "無法更新共用商品，請稍後再試。", refresh: "更新共用商品",
  saveFailed: "無法儲存管理碼，請先複製並備份。",
  limit: (n: number) => `一個雲端服務帳號最多可連結 ${n} 個角色。`,
};

export type AccountText = typeof accountZh;
export const accountText = { "zh-TW": accountZh, en: accountEn, ja: accountJa };
