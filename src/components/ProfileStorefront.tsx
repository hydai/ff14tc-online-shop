"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import { useStoreLanguage } from "./StoreLanguage";
import { useProfiles } from "@/hooks/useProfiles";
import type { Catalog } from "@/lib/items";
import ProfileManager from "./ProfileManager";
import Storefront from "./Storefront";

export default function ProfileStorefront({ catalog, active }: { catalog: Catalog; active: boolean }) {
  const profiles = useProfiles(catalog.market.store, active);
  return <ProfileView catalog={catalog} profiles={profiles} />;
}

interface ProfileViewProps {
  catalog: Catalog;
  profiles: ReturnType<typeof useProfiles>;
  sharedBy?: ReadonlyMap<string, string>;
  onRemove?: (id: string) => void;
  children?: ReactNode;
}

export function ProfileView({ catalog, profiles, sharedBy, onRemove, children }: ProfileViewProps) {
  const { text } = useStoreLanguage();
  const { controller, purchased, wishlist, status } = profiles;
  const owned = useMemo(() => sharedBy?.size
    ? new Set([...purchased, ...sharedBy.keys()]) : purchased, [purchased, sharedBy]);
  const togglePurchased = useCallback((id: string) => {
    controller.toggle("purchased", id, text.defaultName);
  }, [controller, text.defaultName]);
  const toggleWishlist = useCallback((id: string) => {
    controller.toggle("wishlist", id, text.defaultName);
  }, [controller, text.defaultName]);
  return (
    <Storefront
      catalog={catalog}
      purchased={owned}
      sharedBy={sharedBy}
      wishlist={wishlist}
      onTogglePurchased={togglePurchased}
      onToggleWishlist={toggleWishlist}
      syncStatus={status}
      headerControls={<ProfileManager {...profiles} onRemove={onRemove}>{children}</ProfileManager>}
    />
  );
}
