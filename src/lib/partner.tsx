"use client";

import { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import {
  createAccountStore,
  createPersistentStore,
  updateAccountValue,
  useAccountValue,
  useHydrated,
  useStore,
} from "@/lib/store";
import {
  INITIAL_PARTNER_MENU,
  PARTNER_PROFILE,
  type KitchenStatus,
  type PartnerMenuItem,
} from "@/lib/data/partner";

/* -------------------------------------------------------------------------
   Partner session

   Deliberately separate from the customer session in `lib/auth`. A restaurant
   account is not a diner account: signing out of one must not sign you out of
   the other, and a customer session must never open a kitchen's dashboard.
------------------------------------------------------------------------- */

const SESSION_KEY = "grubbox.partner.session.v1";
const ACCOUNTS_KEY = "grubbox.partner.accounts.v1";

/** The ready-made Bukka Hut kitchen, with its orders, menu and history. */
export const DEMO_ACCOUNT_ID = "demo";

export interface PartnerSession {
  /** Absent on sessions saved before sign-up existed: those are the demo. */
  accountId?: string;
  restaurantName: string;
  email: string;
  initial: string;
  /**
   * False when "Keep me signed in" was left unticked: the session then ends
   * with the browser. Absent on older sessions, which were always kept.
   */
  remember?: boolean;
}

export type SignInResult = { ok: true } | { ok: false; reason: "unknown-email" };

/**
 * Set without an expiry, so the browser drops it on close and shares it
 * across tabs — the "until I close the browser" that an unticked
 * "Keep me signed in" promises. sessionStorage would sign out every new tab.
 */
const BROWSER_SESSION_COOKIE = "grubbox_partner_browser_session";

function hasBrowserSessionCookie(): boolean {
  return document.cookie.split("; ").some((part) => part.startsWith(`${BROWSER_SESSION_COOKIE}=`));
}

/** A restaurant created through sign-up. Kept in this browser only. */
export interface PartnerAccount {
  id: string;
  restaurantName: string;
  ownerName: string;
  email: string;
  phone: string;
  city: string;
  cuisine: string;
  createdAt: number;
}

export type PartnerSignUp = Omit<PartnerAccount, "id" | "createdAt">;

const accountsStore = createPersistentStore<Record<string, PartnerAccount>>(
  ACCOUNTS_KEY,
  {},
  (value): value is Record<string, PartnerAccount> =>
    typeof value === "object" && value !== null && !Array.isArray(value),
);

const emailKey = (email: string) => email.trim().toLowerCase();

function sessionFor(
  account: Pick<PartnerAccount, "id" | "restaurantName" | "email">,
): PartnerSession {
  return {
    accountId: account.id,
    restaurantName: account.restaurantName,
    email: account.email,
    initial: account.restaurantName.trim().charAt(0).toUpperCase() || "R",
  };
}

function isPartnerSession(value: unknown): value is PartnerSession | null {
  if (value === null) return true;
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as PartnerSession).email === "string"
  );
}

const partnerSessionStore = createPersistentStore<PartnerSession | null>(
  SESSION_KEY,
  null,
  isPartnerSession,
);

interface PartnerAuthValue {
  session: PartnerSession | null;
  /** The signed-in restaurant; null for the demo kitchen and when signed out. */
  account: PartnerAccount | null;
  /** The id per-restaurant data is kept under; null when signed out. */
  accountId: string | null;
  isDemo: boolean;
  hydrated: boolean;
  /** Opens a restaurant signed up in this browser; fails for any other email. */
  signIn(email: string, remember: boolean): SignInResult;
  /** Opens the ready-made Bukka Hut kitchen. */
  signInDemo(remember: boolean): void;
  /** Creates the restaurant and signs it in. Fails if the email already has one. */
  signUp(details: PartnerSignUp): { ok: true } | { ok: false; reason: "exists" };
  signOut(): void;
}

const PartnerAuthContext = createContext<PartnerAuthValue | null>(null);

export function PartnerAuthProvider({ children }: { children: React.ReactNode }) {
  const session = useStore(partnerSessionStore);
  const accounts = useStore(accountsStore);
  const hydrated = useHydrated();

  // An unticked "Keep me signed in" lasts until the browser closes. The
  // cookie marking this browser session is gone after a restart, so a
  // session that relied on it is ended here.
  useEffect(() => {
    const current = partnerSessionStore.getSnapshot();
    if (current?.remember === false && !hasBrowserSessionCookie()) {
      partnerSessionStore.set(null);
    }
  }, []);

  const start = useCallback((session: PartnerSession, remember: boolean) => {
    if (!remember) document.cookie = `${BROWSER_SESSION_COOKIE}=1; path=/; SameSite=Lax`;
    partnerSessionStore.set({ ...session, remember });
  }, []);

  const signIn = useCallback(
    (email: string, remember: boolean): SignInResult => {
      // There is no server to check a password against, so the email alone
      // picks the restaurant, and only one signed up in this browser counts.
      // The demo kitchen has its own button rather than catching every typo.
      const account = accountsStore.getSnapshot()[emailKey(email)];
      if (!account) return { ok: false, reason: "unknown-email" };
      start(sessionFor(account), remember);
      return { ok: true };
    },
    [start],
  );

  const signInDemo = useCallback(
    (remember: boolean) =>
      start(
        sessionFor({
          id: DEMO_ACCOUNT_ID,
          restaurantName: PARTNER_PROFILE.name,
          email: "demo@bukkahut.com",
        }),
        remember,
      ),
    [start],
  );

  const signUp = useCallback((details: PartnerSignUp) => {
    const key = emailKey(details.email);
    if (accountsStore.getSnapshot()[key]) {
      return { ok: false as const, reason: "exists" as const };
    }
    const account: PartnerAccount = {
      ...details,
      restaurantName: details.restaurantName.trim(),
      email: details.email.trim(),
      id: newId("rest"),
      createdAt: Date.now(),
    };
    accountsStore.update((all) => ({ ...all, [key]: account }));
    partnerSessionStore.set(sessionFor(account));
    return { ok: true as const };
  }, []);

  const signOut = useCallback(() => partnerSessionStore.set(null), []);

  const accountId = session ? (session.accountId ?? DEMO_ACCOUNT_ID) : null;
  const isDemo = accountId === DEMO_ACCOUNT_ID;
  const account = session && !isDemo ? (accounts[emailKey(session.email)] ?? null) : null;

  const value = useMemo(
    () => ({
      session,
      account,
      accountId,
      isDemo,
      hydrated,
      signIn,
      signInDemo,
      signUp,
      signOut,
    }),
    [session, account, accountId, isDemo, hydrated, signIn, signInDemo, signUp, signOut],
  );

  return (
    <PartnerAuthContext.Provider value={value}>
      {children}
    </PartnerAuthContext.Provider>
  );
}

export function usePartnerAuth(): PartnerAuthValue {
  const context = useContext(PartnerAuthContext);
  if (!context) {
    throw new Error("usePartnerAuth must be used inside PartnerAuthProvider");
  }
  return context;
}

/**
 * The partner session where it may not exist. The site header shows partner
 * links on any `/partner/...` address, but a mistyped one renders the root
 * 404 page, outside the `/partner` layout and its provider. Null there.
 */
export function useOptionalPartnerAuth(): PartnerAuthValue | null {
  return useContext(PartnerAuthContext);
}

/* -------------------------------------------------------------------------
   Kitchen state

   Menu, kitchen status and auto-accept persist: a partner sets these
   deliberately and would be annoyed to lose them on reload.

   The live order feed deliberately does NOT persist. Its prep timers tick
   every second, so storing it would mean writing to localStorage 60 times a
   minute; and a simulated feed resetting on reload is the honest behaviour
   until a real backend owns order state.
------------------------------------------------------------------------- */

const MENU_KEY = "grubbox.partner.menu.v1";
const STATUS_KEY = "grubbox.partner.status.v1";
const AUTO_ACCEPT_KEY = "grubbox.partner.autoaccept.v1";

function isMenu(value: unknown): value is PartnerMenuItem[] {
  return Array.isArray(value);
}

/** The demo kitchen's menu, under its original key so edits survive. */
const menuStore = createPersistentStore(MENU_KEY, INITIAL_PARTNER_MENU, isMenu);

/** Every other restaurant's menu, one per account. A new one starts empty. */
const NO_DISHES: PartnerMenuItem[] = [];
const accountMenus = createAccountStore("grubbox.partner.menus.v1", NO_DISHES, isMenu);

const statusStore = createPersistentStore<KitchenStatus>(
  STATUS_KEY,
  "open",
  (value): value is KitchenStatus =>
    value === "open" || value === "busy" || value === "paused",
);

const autoAcceptStore = createPersistentStore<boolean>(
  AUTO_ACCEPT_KEY,
  false,
  (value): value is boolean => typeof value === "boolean",
);

export function usePartnerMenu(accountId: string | null) {
  const demoMenu = useStore(menuStore);
  const ownMenu = useAccountValue(accountMenus, accountId);
  const isDemo = accountId === DEMO_ACCOUNT_ID;
  const menu = isDemo ? demoMenu : ownMenu;
  const hydrated = useHydrated();

  const change = useCallback(
    (recipe: (current: PartnerMenuItem[]) => PartnerMenuItem[]) => {
      if (isDemo) menuStore.update(recipe);
      else updateAccountValue(accountMenus, accountId, recipe);
    },
    [isDemo, accountId],
  );

  const setAvailable = useCallback(
    (id: string, available: boolean) =>
      change((current) =>
        current.map((item) => (item.id === id ? { ...item, available } : item)),
      ),
    [change],
  );

  const upsert = useCallback(
    (item: PartnerMenuItem) =>
      change((current) => {
        const index = current.findIndex((existing) => existing.id === item.id);
        if (index === -1) return [...current, item];
        return current.map((existing) => (existing.id === item.id ? item : existing));
      }),
    [change],
  );

  const remove = useCallback(
    (id: string) => change((current) => current.filter((item) => item.id !== id)),
    [change],
  );

  return {
    menu,
    hydrated,
    find: (id: string) => menu.find((item) => item.id === id) ?? null,
    setAvailable,
    upsert,
    remove,
  };
}

const PAUSE_KEY = "grubbox.partner.paused-until.v1";

/** When a pause ends, as epoch ms. Null when not paused. */
const pausedUntilStore = createPersistentStore<number | null>(
  PAUSE_KEY,
  null,
  (value): value is number | null => value === null || typeof value === "number",
);

export const PAUSE_OPTIONS = [15, 30, 60] as const;

export function useKitchenStatus() {
  const status = useStore(statusStore);
  const pausedUntil = useStore(pausedUntilStore);
  const setStatus = useCallback((next: KitchenStatus) => {
    statusStore.set(next);
    if (next !== "paused") pausedUntilStore.set(null);
  }, []);
  /** Stops new orders for `minutes`, then reopens on its own. */
  const pauseFor = useCallback((minutes: number) => {
    pausedUntilStore.set(Date.now() + minutes * 60_000);
    statusStore.set("paused");
  }, []);
  return {
    status,
    pausedUntil: status === "paused" ? pausedUntil : null,
    setStatus,
    pauseFor,
  };
}

const RULES_KEY = "grubbox.partner.autoaccept-rules.v1";

/**
 * Guardrails on auto-accept: it only says yes while the kitchen has room
 * and inside the hours the owner trusts it to run unattended.
 */
export interface AutoAcceptRules {
  /** Orders cooking or waiting for pickup at once. */
  maxConcurrent: number;
  /** Local hours, 0–24. Auto-accept runs from `startHour` up to `endHour`. */
  startHour: number;
  endHour: number;
}

export const DEFAULT_AUTO_ACCEPT_RULES: AutoAcceptRules = {
  maxConcurrent: 4,
  startHour: 10,
  endHour: 21,
};

const rulesStore = createPersistentStore<AutoAcceptRules>(
  RULES_KEY,
  DEFAULT_AUTO_ACCEPT_RULES,
  (value): value is AutoAcceptRules =>
    typeof value === "object" &&
    value !== null &&
    typeof (value as AutoAcceptRules).maxConcurrent === "number",
);

export function useAutoAcceptRules() {
  const rules = useStore(rulesStore);
  return {
    rules,
    setRules: (patch: Partial<AutoAcceptRules>) =>
      rulesStore.update((current) => ({ ...current, ...patch })),
  };
}

export function useAutoAccept() {
  const autoAccept = useStore(autoAcceptStore);
  return {
    autoAccept,
    setAutoAccept: (next: boolean) => autoAcceptStore.set(next),
  };
}

/** Fresh id for a dish, option group, or choice. */
export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

/* -------------------------------------------------------------------------
   Verification (KYC)

   What a new restaurant hands over before it can take orders: three
   documents and the account its money goes to. Saved per restaurant, so
   closing the setup window halfway loses nothing. The demo kitchen is
   already verified.
------------------------------------------------------------------------- */

export const KYC_DOCUMENTS = [
  { slug: "cac", label: "CAC / business registration" },
  { slug: "id", label: "Owner’s valid ID" },
  { slug: "permit", label: "Food handling permit" },
] as const;

export type KycDocument = (typeof KYC_DOCUMENTS)[number]["slug"];

export interface PayoutAccount {
  bank: string;
  accountNumber: string;
  accountName: string;
}

export interface KycState {
  /** File names picked for each document. Nothing is uploaded in the demo. */
  documents: Partial<Record<KycDocument, string>>;
  payout: PayoutAccount | null;
  /** When the owner finished setup; null until then. */
  completedAt: number | null;
}

const EMPTY_KYC: KycState = { documents: {}, payout: null, completedAt: null };

const DEMO_KYC: KycState = {
  documents: { cac: "bukka-hut-cac.pdf", id: "owner-id.jpg", permit: "food-permit-2026.pdf" },
  payout: { bank: "GTBank", accountNumber: "0123456789", accountName: "Bukka Hut Ltd" },
  completedAt: 0,
};

const kycAccounts = createAccountStore(
  "grubbox.partner.kyc.v1",
  EMPTY_KYC,
  (value): value is KycState =>
    typeof value === "object" &&
    value !== null &&
    typeof (value as KycState).documents === "object",
);

export function usePartnerKyc(accountId: string | null) {
  const own = useAccountValue(kycAccounts, accountId);
  const isDemo = accountId === DEMO_ACCOUNT_ID;
  const kyc = isDemo ? DEMO_KYC : own;

  const change = useCallback(
    (patch: (current: KycState) => KycState) => {
      if (!isDemo) updateAccountValue(kycAccounts, accountId, patch);
    },
    [isDemo, accountId],
  );

  const documentsDone = KYC_DOCUMENTS.every((doc) => kyc.documents[doc.slug]);
  const payoutDone = kyc.payout !== null;
  const verified = kyc.completedAt !== null;

  return {
    kyc,
    documentsDone,
    payoutDone,
    verified,
    /** Documents, payout, and the final confirm. */
    stepsLeft: (documentsDone ? 0 : 1) + (payoutDone ? 0 : 1) + (verified ? 0 : 1),
    setDocument: (slug: KycDocument, fileName: string) =>
      change((current) => ({ ...current, documents: { ...current.documents, [slug]: fileName } })),
    setPayout: (payout: PayoutAccount) => change((current) => ({ ...current, payout })),
    complete: () => change((current) => ({ ...current, completedAt: Date.now() })),
  };
}
