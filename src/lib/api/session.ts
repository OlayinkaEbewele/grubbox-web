import { cookies, headers } from "next/headers";
import { apiFetch, apiRaw, type ApiRequest } from "./server";
import { isApiError } from "./errors";

/**
 * The backend-for-frontend session: the API's tokens live in an httpOnly
 * cookie that only our route handlers read, so browser code never sees them.
 *
 * Only route handlers and server actions may call the functions that refresh,
 * because a refresh rotates the refresh token and the new one has to be
 * written back to the cookie. A server component can't set cookies; if it
 * refreshed, the browser would keep the old token, the next refresh would
 * present an already-used token, and the API would revoke the whole session.
 */

export interface ApiTokens {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  refreshExpiresAt: string;
  sessionId?: string;
  remember?: boolean;
}

/** What the cookie holds. Short keys keep it well under the 4 KB limit. */
interface StoredSession {
  /** Access token. */
  a: string;
  /** Access token expiry, epoch ms. */
  e: number;
  /** Refresh token. */
  r: string;
  /** Refresh token expiry, ISO. */
  x: string;
  /** Keep me signed in. False → a browser-session cookie. */
  m: boolean;
}

export interface SessionKind {
  cookie: string;
  refreshPath: string;
  logoutPath: string;
}

/**
 * Whether this request came over HTTPS. The cookie is `Secure` (and
 * `__Host-` prefixed, which pins it to this exact host and path `/`)
 * whenever it can be. Plain-http localhost, including `next start` on a
 * laptop, can't hold a Secure cookie in every browser, so it gets a plain one.
 */
async function isHttps(): Promise<boolean> {
  const proto = (await headers()).get("x-forwarded-proto")?.split(",")[0]?.trim();
  return proto === "https";
}

async function cookieFor(kind: SessionKind): Promise<{ name: string; secure: boolean }> {
  const secure = await isHttps();
  return { name: secure ? `__Host-${kind.cookie}` : kind.cookie, secure };
}

export const CUSTOMER: SessionKind = {
  /** Base cookie name; `__Host-` is added over HTTPS. */
  cookie: "gb_customer",
  refreshPath: "/auth/refresh",
  logoutPath: "/auth/logout",
};

/** Refresh a little early so a request never sets off with a dying token. */
const REFRESH_MARGIN_MS = 30_000;

function encode(session: StoredSession): string {
  return Buffer.from(JSON.stringify(session)).toString("base64url");
}

function decode(value: string | undefined): StoredSession | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (typeof parsed?.a === "string" && typeof parsed?.r === "string") {
      return parsed as StoredSession;
    }
  } catch {
    // A cookie we can't read is the same as no cookie.
  }
  return null;
}

function fromTokens(tokens: ApiTokens, remember: boolean): StoredSession {
  return {
    a: tokens.accessToken,
    e: Date.now() + tokens.expiresIn * 1000,
    r: tokens.refreshToken,
    x: tokens.refreshExpiresAt,
    m: tokens.remember ?? remember,
  };
}

export async function readSession(kind: SessionKind): Promise<StoredSession | null> {
  const { name } = await cookieFor(kind);
  return decode((await cookies()).get(name)?.value);
}

/** Whether a session cookie exists at all. Safe in server components. */
export async function hasSession(kind: SessionKind): Promise<boolean> {
  return (await readSession(kind)) !== null;
}

async function writeSession(kind: SessionKind, session: StoredSession) {
  const expires = new Date(session.x);
  const { name, secure } = await cookieFor(kind);
  (await cookies()).set(name, encode(session), {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    // Without an expiry the cookie dies with the browser: "don't keep me
    // signed in".
    ...(session.m && !Number.isNaN(expires.getTime()) ? { expires } : {}),
  });
}

export async function clearSession(kind: SessionKind) {
  const { name, secure } = await cookieFor(kind);
  (await cookies()).delete({ name, path: "/", secure });
}

/** Stores the tokens from a sign-in or sign-up response. */
export async function startSession(kind: SessionKind, tokens: ApiTokens, remember = true) {
  await writeSession(kind, fromTokens(tokens, remember));
}

/**
 * Refreshes in flight or just finished, by the refresh token they used. Two
 * requests that find the same expired token share one refresh instead of
 * both presenting it (the second would look like token theft and end the
 * session). Finished ones linger briefly for requests that left the browser
 * with the old cookie.
 */
const refreshes = new Map<string, Promise<StoredSession | null>>();

function refresh(kind: SessionKind, session: StoredSession): Promise<StoredSession | null> {
  const existing = refreshes.get(session.r);
  if (existing) return existing;

  const pending = (async () => {
    try {
      const data = await apiFetch<{ tokens?: ApiTokens } & Partial<ApiTokens>>(
        kind.refreshPath,
        { method: "POST", body: { refreshToken: session.r } },
      );
      const tokens = (data.tokens ?? data) as ApiTokens;
      return fromTokens(tokens, session.m);
    } catch (error) {
      // Only a definite "no" from the API ends the session; a network blip
      // shouldn't sign anyone out.
      if (isApiError(error) && error.status >= 400 && error.status < 500) return null;
      throw error;
    }
  })();

  refreshes.set(session.r, pending);
  pending.finally(() => setTimeout(() => refreshes.delete(session.r), 15_000)).catch(() => {});
  return pending;
}

async function refreshAndStore(kind: SessionKind, session: StoredSession) {
  const next = await refresh(kind, session);
  if (next) await writeSession(kind, next);
  else await clearSession(kind);
  return next;
}

/**
 * Calls the API as the signed-in person, refreshing the access token first
 * if it's about to expire and once more if the API still says it expired.
 * Returns null when there's no usable session (the cookie is cleared).
 * Route handlers and server actions only — see the note at the top.
 */
export async function authedRaw(
  kind: SessionKind,
  path: string,
  request: Omit<ApiRequest, "token"> = {},
  rawBody?: string,
): Promise<Response | null> {
  let session = await readSession(kind);
  if (!session) return null;

  if (session.e - Date.now() < REFRESH_MARGIN_MS) {
    session = await refreshAndStore(kind, session);
    if (!session) return null;
  }

  let response = await apiRaw(path, { ...request, token: session.a }, rawBody);
  if (response.status === 401) {
    session = await refreshAndStore(kind, session);
    if (!session) return null;
    response = await apiRaw(path, { ...request, token: session.a }, rawBody);
  }
  return response;
}

/** Signs out at the API (best effort) and clears the cookie. */
export async function endSession(kind: SessionKind) {
  const session = await readSession(kind);
  if (session) {
    try {
      await apiRaw(kind.logoutPath, { method: "POST", token: session.a });
    } catch {
      // Signing out locally matters more than telling the API.
    }
  }
  await clearSession(kind);
}
