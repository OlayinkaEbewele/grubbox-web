"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { API_ENABLED } from "@/lib/api/config";
import { bff, customerApi } from "@/lib/api/browser";
import type { ApiCustomer } from "@/lib/api/customer";
import { createPersistentStore, useHydrated, useStore } from "@/lib/store";

const STORAGE_KEY = "grubbox.session.v1";

export interface Session {
  /**
   * Stable id for everything stored against the account — addresses, cards,
   * wallet, orders. Separate from the email so changing the email keeps them.
   * Sessions saved before it existed fall back to the email.
   */
  accountId?: string;
  name: string;
  email: string;
  /** Single letter, used when no avatar has been picked. */
  initial: string;
  phone?: string;
  /** ISO time the account was created. Missing on older sessions. */
  joinedAt?: string;
  /** A preset emoji avatar. Null means fall back to the initial. */
  avatar?: string | null;
}

/**
 * No session is the default: a first-time visitor is logged out, and stays
 * that way until they sign in. `null` rather than a guest object so every
 * check is a plain truthiness test.
 */
function isSession(value: unknown): value is Session | null {
  if (value === null) return true;
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as Session).email === "string" &&
    typeof (value as Session).name === "string"
  );
}

const sessionStore = createPersistentStore<Session | null>(
  STORAGE_KEY,
  null,
  isSession,
);

/**
 * What the browser remembers about each account between sign-ins, so signing
 * back in restores the name, phone and picture instead of rebuilding them from
 * the email. Keyed by account id. A backend replaces this with a users table.
 */
interface AccountRecord {
  id: string;
  /** Normalised — see `normaliseEmail`. */
  email: string;
  name: string;
  phone?: string;
  avatar?: string | null;
  createdAt: string;
}

const ACCOUNTS_KEY = "grubbox.accounts.v1";

const accountsStore = createPersistentStore<Record<string, AccountRecord>>(
  ACCOUNTS_KEY,
  {},
  (value): value is Record<string, AccountRecord> =>
    typeof value === "object" && value !== null && !Array.isArray(value),
);

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** The id account data is stored under, or null when signed out. */
export function accountIdOf(session: Session | null): string | null {
  if (!session) return null;
  return session.accountId ?? normaliseEmail(session.email);
}

function newAccountId(): string {
  return `acct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function initialOf(name: string): string {
  return name.charAt(0).toUpperCase() || "G";
}

/** "adaeze.okafor@email.com" → "Adaeze Okafor". */
function nameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "";
  const words = local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1));
  return words.join(" ") || "Grub Box member";
}

/** `reset` is the "choose a new password" step from an emailed link. */
export type AuthMode = "login" | "signup" | "reset";

interface SignInInput {
  /** Sign in to an existing account, or create one. */
  mode: "login" | "signup";
  email: string;
  /** Required with the API; ignored by the in-browser demo. */
  password?: string;
  /** Present on sign-up, where the person told us their name directly. */
  name?: string;
  phone?: string;
}

/** The API's customer as the session the app has always used. */
function sessionFromCustomer(customer: ApiCustomer): Session {
  return {
    accountId: customer.id,
    name: customer.name,
    email: customer.email,
    initial: initialOf(customer.name),
    phone: customer.phone ?? undefined,
    joinedAt: customer.joinedAt,
    avatar: customer.avatar,
  };
}

interface AuthContextValue {
  session: Session | null;
  /** False until the persisted session is readable — see `useHydrated`. */
  hydrated: boolean;
  /**
   * Signs in or creates the account. With the API, rejects with an
   * `ApiError` (wrong password, email taken, field errors) for the form to
   * show.
   */
  signIn(input: SignInInput): Promise<void>;
  signOut(): Promise<void>;
  /**
   * Edits the signed-in person's own details. No-op when signed out. With the
   * API, rejects with an `ApiError` for the form to show.
   */
  updateProfile(patch: Partial<Omit<Session, "initial">>): Promise<void>;
  /** Opens the app-wide sign-in dialog on the given tab. */
  openAuth(mode?: AuthMode): void;
  /** Opens the dialog on "choose a new password" for an emailed reset link. */
  openReset(token: string): void;
  closeAuth(): void;
  /** The tab the dialog should show, or null when it's closed. */
  authMode: AuthMode | null;
  /** The token from a reset link, while the reset step is open. */
  resetToken: string | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const session = useStore(sessionStore);
  const hydrated = useHydrated();
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(null);

  // With the API, the cookie is the truth and the stored session is only a
  // copy that lets the header render straight away. Check it once per load:
  // a session that ended elsewhere (signed out on another device, expired)
  // clears here, and a fresh profile replaces a stale one.
  useEffect(() => {
    if (!API_ENABLED) return;
    let cancelled = false;
    bff<{ customer: ApiCustomer | null }>("/api/auth/session")
      .then(({ customer }) => {
        if (cancelled) return;
        sessionStore.set(customer ? sessionFromCustomer(customer) : null);
      })
      .catch(() => {
        // Unreachable API: keep what we have rather than signing people out.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(
    async ({ mode, email, password, name, phone }: SignInInput) => {
      if (API_ENABLED) {
        const { customer } = await bff<{ customer: ApiCustomer }>(
          mode === "signup" ? "/api/auth/signup" : "/api/auth/login",
          {
            method: "POST",
            body:
              mode === "signup"
                ? { name: name?.trim(), email: email.trim(), phone: phone?.trim(), password }
                : { email: email.trim(), password },
          },
        );
        sessionStore.set(sessionFromCustomer(customer));
        setAuthMode(null);
        return;
      }

      const key = normaliseEmail(email);
      const existing = Object.values(accountsStore.getSnapshot()).find(
        (account) => account.email === key,
      );
      // A new email is a new, empty account. A known one gets its own details
      // back; anything typed on sign-up takes precedence.
      const record: AccountRecord = {
        id: existing?.id ?? newAccountId(),
        email: key,
        name: name?.trim() || existing?.name || nameFromEmail(email),
        phone: phone?.trim() || existing?.phone,
        avatar: existing?.avatar ?? null,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      };
      accountsStore.update((current) => ({ ...current, [record.id]: record }));
      sessionStore.set({
        accountId: record.id,
        name: record.name,
        email: email.trim(),
        initial: initialOf(record.name),
        phone: record.phone,
        avatar: record.avatar,
        joinedAt: record.createdAt,
      });
      setAuthMode(null);
    },
    [],
  );

  const signOut = useCallback(async () => {
    // Clear locally first so the screen responds at once, even if the API
    // is slow to answer.
    sessionStore.set(null);
    if (API_ENABLED) {
      await bff("/api/auth/logout", { method: "POST" }).catch(() => {});
    }
  }, []);

  const updateProfile = useCallback(
    async (patch: Partial<Omit<Session, "initial">>) => {
      const current = sessionStore.getSnapshot();
      if (!current) return;

      if (API_ENABLED) {
        // Only what changed, so an untouched phone or email is never
        // re-validated or re-verified.
        const body: Record<string, unknown> = {};
        if (patch.name !== undefined && patch.name.trim() !== current.name) {
          body.name = patch.name.trim();
        }
        if (patch.phone !== undefined && patch.phone.trim() !== (current.phone ?? "")) {
          body.phone = patch.phone.trim();
        }
        if (patch.avatar !== undefined && patch.avatar !== (current.avatar ?? null)) {
          body.avatar = patch.avatar;
        }
        if (patch.email !== undefined && patch.email.trim() !== current.email) {
          body.email = patch.email.trim();
        }
        if (Object.keys(body).length === 0) return;
        const customer = await customerApi<ApiCustomer>("/me", { method: "PATCH", body });
        sessionStore.set(sessionFromCustomer(customer));
        return;
      }

      // The avatar letter follows the name rather than being edited directly.
      const next = { ...current, ...patch };
      // The id comes from before the edit, so a new email keeps the same data.
      const id = accountIdOf(current) as string;
      const session = { ...next, accountId: id, initial: initialOf(next.name) };
      sessionStore.set(session);
      accountsStore.update((accounts) => ({
        ...accounts,
        [id]: {
          id,
          email: normaliseEmail(session.email),
          name: session.name,
          phone: session.phone,
          avatar: session.avatar ?? null,
          createdAt: accounts[id]?.createdAt ?? new Date().toISOString(),
        },
      }));
    },
    [],
  );

  const openAuth = useCallback((mode: AuthMode = "login") => {
    setAuthMode(mode);
  }, []);

  const openReset = useCallback((token: string) => {
    setResetToken(token);
    setAuthMode("reset");
  }, []);

  const closeAuth = useCallback(() => {
    setAuthMode(null);
    setResetToken(null);
  }, []);

  const value = useMemo(
    () => ({
      session,
      hydrated,
      signIn,
      signOut,
      updateProfile,
      openAuth,
      openReset,
      closeAuth,
      authMode,
      resetToken,
    }),
    [
      session,
      hydrated,
      signIn,
      signOut,
      updateProfile,
      openAuth,
      openReset,
      closeAuth,
      authMode,
      resetToken,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}

/** The signed-in account's id, or null. What account-scoped stores key on. */
export function useAccountId(): string | null {
  return accountIdOf(useAuth().session);
}
