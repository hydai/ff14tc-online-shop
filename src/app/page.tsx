"use client";

import { lazy, Suspense, useState, useSyncExternalStore } from "react";
import data from "../../data/items.json";
import ProfileStorefront from "@/components/ProfileStorefront";
import StoreWelcome from "@/components/StoreWelcome";
import { StoreMenuProvider } from "@/components/StoreSwitcher";
import { createTcCatalog } from "@/lib/items";
import { initialStore, remember, storeKey, uiKey } from "@/lib/storePreferences";
import type { Language } from "@/lib/storeText";
import type { Store } from "@/types";

const catalog = createTcCatalog(data);
const GlobalStorefront = lazy(() => import("./global/GlobalStorefront"));
const subscribe = () => () => {};

export default function Home() {
  const [selected, setSelected] = useState(initialStore);
  const [firstLanguage, setFirstLanguage] = useState<Language>("zh-TW");
  // Keep the static TC export, but wait for this tab's selection before loading
  // profiles. A choice in another tab must never switch an open character.
  const store = useSyncExternalStore(subscribe, () => selected, () => undefined);

  function selectStore(next: Store, welcomeLanguage?: Language) {
    if (next === "global" && welcomeLanguage) {
      setFirstLanguage(welcomeLanguage);
      remember(uiKey, welcomeLanguage);
    }
    remember(storeKey, next);
    setSelected(next);
  }

  return (
    <StoreMenuProvider selectStore={selectStore}>
      {store === null && <StoreWelcome onChoose={selectStore} />}
      {store === "global" ? (
        <Suspense fallback={<p role="status" className="shell py-8 text-mist">載入國際服商城…</p>}>
          <GlobalStorefront firstLanguage={firstLanguage} />
        </Suspense>
      ) : (
        <TaiwanStorefront active={store === "tc"} />
      )}
    </StoreMenuProvider>
  );
}

function TaiwanStorefront({ active }: { active: boolean }) {
  return (
    <div className="min-h-screen" inert={!active}>
      <ProfileStorefront catalog={catalog} active={active} />

      <footer className="shell pt-14 pb-11 text-xs leading-[1.8] text-dim">
        <div aria-hidden="true" className="mb-[18px] flex gap-1.5">
          <span className="h-2 w-12 -skew-x-20 bg-gold" />
          <span className="h-2 w-[22px] -skew-x-20 bg-aether" />
          <span className="h-2 w-2.5 -skew-x-20 bg-parchment" />
        </div>
        <p>FINAL FANTASY XIV © SQUARE ENIX</p>
        <p>Published by USERJOY Technology Co., Ltd. Jointly Published by NADA HOLDINGS.</p>
        <p className="max-w-[900px]">
          FINAL FANTASY is a registered trademark of Square Enix Holdings Co., Ltd.
          All FINAL FANTASY XIV content and materials are trademarks and copyrights of Square Enix or its licensors.
          This site is not affiliated with or endorsed by Square Enix, USERJOY Technology, or NADA HOLDINGS.
        </p>
        <p className="pt-1.5">
          Source code licensed under{" "}
          <a
            href="https://github.com/hydai/ff14tc-online-shop/blob/master/LICENSE"
            className="text-gold underline hover:text-gold-light"
            target="_blank"
            rel="noopener noreferrer"
          >
            Apache-2.0
          </a>
        </p>
      </footer>
    </div>
  );
}
