"use client";

import { useCallback } from "react";
import { useAccountId } from "@/lib/auth";
import {
  createAccountStore,
  readAccountValue,
  updateAccountValue,
  useAccountValue,
  useHydrated,
} from "@/lib/store";
import type { SavedAddress, SavedPayment } from "@/lib/data/profile";
import type { Naira } from "@/lib/types";

/**
 * Addresses, cards, wallet and notification settings — each kept per account.
 *
 * These used to be one shared set seeded from demo data, so every new sign-up
 * arrived with someone else’s home address, two cards and ₦12,000. Now each
 * account starts empty and only holds what its owner added.
 */

// --- addresses -------------------------------------------------------------

const NO_ADDRESSES: SavedAddress[] = [];

const addressStore = createAccountStore(
  "grubbox.addresses.v2",
  NO_ADDRESSES,
  (value): value is SavedAddress[] => Array.isArray(value),
);

const defaultAddressStore = createAccountStore<string | null>(
  "grubbox.address.default.v2",
  null,
  (value): value is string | null => value === null || typeof value === "string",
);

export interface AddressDraft {
  label: string;
  type: string;
  detail: string;
  icon: string;
}

export const ADDRESS_TYPES = ["House", "Office", "Apartment", "Other"] as const;
export const ADDRESS_ICONS = ["🏠", "🏢", "🏘️", "📍", "🏨", "🎓"] as const;

export function useAddresses() {
  const accountId = useAccountId();
  const addresses = useAccountValue(addressStore, accountId);
  const defaultId = useAccountValue(defaultAddressStore, accountId);
  const hydrated = useHydrated();

  const add = useCallback(
    (draft: AddressDraft) => {
      const id = `addr-${Date.now().toString(36)}`;
      updateAccountValue(addressStore, accountId, (current) => [
        ...current,
        { id, ...draft },
      ]);
      // The first address saved is the obvious default.
      updateAccountValue(defaultAddressStore, accountId, (current) => current ?? id);
      return id;
    },
    [accountId],
  );

  const update = useCallback(
    (id: string, draft: AddressDraft) => {
      updateAccountValue(addressStore, accountId, (current) =>
        current.map((a) => (a.id === id ? { ...a, ...draft } : a)),
      );
    },
    [accountId],
  );

  const remove = useCallback(
    (id: string) => {
      updateAccountValue(addressStore, accountId, (current) =>
        current.filter((a) => a.id !== id),
      );
      // Never leave the default pointing at something that no longer exists.
      updateAccountValue(defaultAddressStore, accountId, (current) =>
        current === id ? null : current,
      );
    },
    [accountId],
  );

  const setDefault = useCallback(
    (id: string) => updateAccountValue(defaultAddressStore, accountId, () => id),
    [accountId],
  );

  return {
    addresses,
    defaultId,
    /** The default, if it still exists. */
    defaultAddress: addresses.find((a) => a.id === defaultId) ?? null,
    hydrated,
    find: (id: string) => addresses.find((a) => a.id === id) ?? null,
    add,
    update,
    remove,
    setDefault,
  };
}

// --- cards -----------------------------------------------------------------

const NO_CARDS: SavedPayment[] = [];

/** Saved cards. The wallet isn’t stored here — it’s a balance, see below. */
const paymentStore = createAccountStore(
  "grubbox.payments.v2",
  NO_CARDS,
  (value): value is SavedPayment[] => Array.isArray(value),
);

/** Card art per network, so a new card doesn’t land looking unstyled. */
export const CARD_NETWORKS = {
  VISA: "bg-[#1a1f71] text-white",
  MASTERCARD: "bg-[#eb001b] text-white",
  VERVE: "bg-[#00425f] text-white",
} as const;

export type CardNetwork = keyof typeof CARD_NETWORKS;

export interface PaymentDraft {
  label: string;
  detail: string;
  network: CardNetwork;
}

export function usePayments() {
  const accountId = useAccountId();
  const payments = useAccountValue(paymentStore, accountId);
  const hydrated = useHydrated();

  const add = useCallback(
    (draft: PaymentDraft) => {
      const id = `pay-${Date.now().toString(36)}`;
      updateAccountValue(paymentStore, accountId, (current) => [
        ...current,
        {
          id,
          kind: "card" as const,
          label: draft.label,
          detail: draft.detail,
          network: draft.network,
          badgeClass: CARD_NETWORKS[draft.network],
        },
      ]);
      return id;
    },
    [accountId],
  );

  const update = useCallback(
    (id: string, draft: PaymentDraft) => {
      updateAccountValue(paymentStore, accountId, (current) =>
        current.map((p) =>
          p.id === id
            ? {
                ...p,
                label: draft.label,
                detail: draft.detail,
                network: draft.network,
                badgeClass: CARD_NETWORKS[draft.network],
              }
            : p,
        ),
      );
    },
    [accountId],
  );

  const remove = useCallback(
    (id: string) => {
      updateAccountValue(paymentStore, accountId, (current) =>
        current.filter((p) => p.id !== id),
      );
    },
    [accountId],
  );

  return {
    payments,
    hydrated,
    find: (id: string) => payments.find((p) => p.id === id) ?? null,
    add,
    update,
    remove,
  };
}

// --- wallet ----------------------------------------------------------------

const walletStore = createAccountStore<Naira>(
  "grubbox.wallet.v2",
  0,
  (value): value is Naira => typeof value === "number" && value >= 0,
);

export const TOP_UP_PRESETS: Naira[] = [2000, 5000, 10000, 20000];

export function useWallet() {
  const accountId = useAccountId();
  const balance = useAccountValue(walletStore, accountId);
  const hydrated = useHydrated();

  const topUp = useCallback(
    (amount: Naira) => {
      updateAccountValue(walletStore, accountId, (current) => current + amount);
    },
    [accountId],
  );

  /** Takes `amount` off the balance. False, and nothing taken, if it’s short. */
  const spend = useCallback(
    (amount: Naira): boolean => {
      if (!accountId || amount > readAccountValue(walletStore, accountId)) return false;
      updateAccountValue(walletStore, accountId, (current) => current - amount);
      return true;
    },
    [accountId],
  );

  return { balance, hydrated, topUp, spend };
}

// --- notification + privacy settings ---------------------------------------

export interface AccountSettings {
  orderUpdates: boolean;
  promotions: boolean;
  newRestaurants: boolean;
  smsUpdates: boolean;
  emailReceipts: boolean;
  shareActivity: boolean;
  personalisedAds: boolean;
  locationHistory: boolean;
}

const DEFAULT_SETTINGS: AccountSettings = {
  orderUpdates: true,
  promotions: true,
  newRestaurants: false,
  smsUpdates: true,
  emailReceipts: true,
  shareActivity: false,
  personalisedAds: false,
  locationHistory: true,
};

function isSettings(value: unknown): value is AccountSettings {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const settingsStore = createAccountStore(
  "grubbox.settings.v2",
  DEFAULT_SETTINGS,
  isSettings,
);

export function useAccountSettings() {
  const accountId = useAccountId();
  const stored = useAccountValue(settingsStore, accountId);
  const hydrated = useHydrated();

  const set = useCallback(
    (key: keyof AccountSettings, value: boolean) => {
      updateAccountValue(settingsStore, accountId, (current) => ({
        ...current,
        [key]: value,
      }));
    },
    [accountId],
  );

  // Spread over the defaults so a setting added later doesn't read undefined
  // for anyone with a stored object from before it existed.
  return { settings: { ...DEFAULT_SETTINGS, ...stored }, hydrated, set };
}
