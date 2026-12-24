"use client";

import { useCallback } from "react";
import { createPersistentStore, useStore } from "@/lib/store";
import type { Naira, Restaurant } from "@/lib/types";

/**
 * Settings a restaurant controls for its own listing, keyed by slug.
 *
 * With a backend this is the restaurant record the partner portal writes and
 * the customer app reads. Here both sides share the browser, so a partner
 * saving a value in Settings is what customers in that browser see. Only what
 * a partner has changed is stored; everything else falls back to the listing.
 */
export interface RestaurantSettings {
  /** Smallest food subtotal the kitchen accepts. 0 means no minimum. */
  minimumOrder?: Naira;
}

const STORAGE_KEY = "grubbox.restaurant-settings.v1";

type SettingsBySlug = Record<string, RestaurantSettings>;

const NO_SETTINGS: SettingsBySlug = {};

function isSettings(value: unknown): value is SettingsBySlug {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const settingsStore = createPersistentStore(STORAGE_KEY, NO_SETTINGS, isSettings);

/** The highest minimum a partner can set — guards against a stray extra zero. */
export const MAX_MINIMUM_ORDER: Naira = 50_000;

function validMinimum(value: unknown): value is Naira {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_MINIMUM_ORDER
  );
}

type Listing = Pick<Restaurant, "slug" | "minimumOrder">;

/** The minimum order customers must meet: the kitchen's own, else the listing's. */
export function useMinimumOrder(restaurant: Listing): Naira {
  const settings = useStore(settingsStore)[restaurant.slug];
  return validMinimum(settings?.minimumOrder)
    ? settings.minimumOrder
    : restaurant.minimumOrder;
}

/** Read and change one restaurant's settings — used by the partner portal. */
export function useRestaurantSettings(restaurant: Listing) {
  const minimumOrder = useMinimumOrder(restaurant);

  const setMinimumOrder = useCallback(
    (value: Naira) => {
      if (!validMinimum(value)) {
        throw new RangeError(`Minimum order must be 0–${MAX_MINIMUM_ORDER}`);
      }
      settingsStore.update((current) => ({
        ...current,
        [restaurant.slug]: { ...current[restaurant.slug], minimumOrder: value },
      }));
    },
    [restaurant.slug],
  );

  return { minimumOrder, setMinimumOrder };
}
