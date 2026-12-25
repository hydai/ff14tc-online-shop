"use client";

import { useCallback } from "react";
import { useStoreLanguage } from "./StoreLanguage";
import { useProfiles } from "@/hooks/useProfiles";
import type { Catalog } from "@/lib/items";
import ProfileManager from "./ProfileManager";
import Storefront from "./Storefront";

export default function ProfileStorefront({ catalog }: { catalog: Catalog }) {
  const { text } = useStoreLanguage();
  const profiles = useProfiles(catalog.market.store);
  const { controller, purchased, wishlist, status } = profiles;
  const togglePurchased = useCallback((id: string) => {
    controller.toggle("purchased", id, text.defaultName);
  }, [controller, text.defaultName]);
  const toggleWishlist = useCallback((id: string) => {
    controller.toggle("wishlist", id, text.defaultName);
  }, [controller, text.defaultName]);
  return (
    <Storefront
      catalog={catalog}
      purchased={purchased}
      wishlist={wishlist}
      onTogglePurchased={togglePurchased}
      onToggleWishlist={toggleWishlist}
      syncStatus={status}
      headerControls={<ProfileManager {...profiles} />}
    />
  );
}
