"use client";

import { useCallback } from "react";
import { useAccountId, useAuth } from "@/lib/auth";
import {
  createAccountStore,
  updateAccountValue,
  useAccountValue,
  useHydrated,
} from "@/lib/store";

/** Restaurant slugs, newest first. */
type Favourites = string[];

const NONE: Favourites = [];

function isFavourites(value: unknown): value is Favourites {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

/** Per account, so a new sign-up starts with no saved restaurants. */
const favouritesStore = createAccountStore(
  "grubbox.favourites.v2",
  NONE,
  isFavourites,
);

interface FavouritesValue {
  slugs: Favourites;
  /** False until the persisted list is readable — see `useHydrated`. */
  hydrated: boolean;
  isFavourite(slug: string): boolean;
  /** Signed out, this asks the person to sign in instead. */
  toggle(slug: string): void;
  remove(slug: string): void;
}

/**
 * Saved restaurants. The heart toggles on the restaurant page and order rows
 * used to be local `useState`, so a save vanished on reload and `/favourites`
 * had nothing to show. This is the shared source they both write to.
 */
export function useFavourites(): FavouritesValue {
  const accountId = useAccountId();
  const { openAuth } = useAuth();
  const slugs = useAccountValue(favouritesStore, accountId);
  const hydrated = useHydrated();

  const toggle = useCallback(
    (slug: string) => {
      if (!accountId) {
        openAuth("login");
        return;
      }
      updateAccountValue(favouritesStore, accountId, (current) =>
        current.includes(slug)
          ? current.filter((s) => s !== slug)
          : [slug, ...current],
      );
    },
    [accountId, openAuth],
  );

  const remove = useCallback(
    (slug: string) => {
      updateAccountValue(favouritesStore, accountId, (current) =>
        current.filter((s) => s !== slug),
      );
    },
    [accountId],
  );

  return {
    slugs,
    hydrated,
    isFavourite: (slug) => slugs.includes(slug),
    toggle,
    remove,
  };
}
