"use client";

import { useStoreLanguage } from "./StoreLanguage";
import { useProfiles } from "@/hooks/useProfiles";
import type { Catalog } from "@/lib/items";
import ProfileManager from "./ProfileManager";
import Storefront from "./Storefront";

export default function ProfileStorefront({ catalog }: { catalog: Catalog }) {
  const { text } = useStoreLanguage();
  const profiles = useProfiles(catalog.market.store);
  const { controller, purchased, wishlist, status } = profiles;
  return (
    <Storefront
      catalog={catalog}
      purchased={purchased}
      wishlist={wishlist}
      onTogglePurchased={(id) => controller.toggle("purchased", id, text.defaultName)}
      onToggleWishlist={(id) => controller.toggle("wishlist", id, text.defaultName)}
      syncStatus={status}
      headerControls={<ProfileManager {...profiles} />}
    />
  );
}
