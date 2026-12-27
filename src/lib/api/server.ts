import { unstable_rethrow } from "next/navigation";
import { apiBaseUrl } from "./config";
import { toCamel, toSnake } from "./case";
import { ApiError, NETWORK_ERROR, errorFromBody } from "./errors";

/**
 * Server-side calls to the Grub Box API. Used by server components (public
 * catalogue reads) and by the route handlers under `app/api`, which hold the
 * signed-in person's tokens. Never imported by browser code: the browser only
 * ever talks to our own route handlers.
 */

export interface ApiRequest {
  method?: string;
  /** Plain camelCase object; sent as snake_case JSON. */
  body?: unknown;
  /** Query parameters; empty and undefined values are dropped. */
  query?: Record<string, string | number | boolean | null | undefined>;
  /** Bearer access token. */
  token?: string;
  headers?: Record<string, string>;
  /**
   * Catalogue reads change by the minute (sold out, busy, paused), so nothing
   * is cached unless a caller asks for it.
   */
  cache?: RequestCache;
}

/**
 * The first request after the staging server has been idle can take up to a
 * minute while it wakes, so the limit is generous.
 */
const TIMEOUT_MS = 65_000;

function requireBaseUrl(): string {
  const base = apiBaseUrl();
  if (!base) throw new Error("GRUBBOX_API_URL is not set");
  return base;
}

function buildUrl(path: string, query?: ApiRequest["query"]): string {
  const url = new URL(requireBaseUrl() + (path.startsWith("/") ? path : `/${path}`));
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === "") continue;
    url.searchParams.set(key, String(value));
  }
  return url.toString();
}

/**
 * The raw response, for the route handlers that pass a response straight
 * through. Throws `ApiError` only when the API can't be reached at all.
 */
export async function apiRaw(
  path: string,
  { method = "GET", body, query, token, headers, cache = "no-store" }: ApiRequest = {},
  /** Already-serialised body, for proxying without re-encoding. */
  rawBody?: string,
): Promise<Response> {
  const outgoing: Record<string, string> = { accept: "application/json", ...headers };
  if (token) outgoing.authorization = `Bearer ${token}`;

  let payload: string | undefined = rawBody;
  if (payload === undefined && body !== undefined) {
    payload = JSON.stringify(toSnake(body));
  }
  if (payload !== undefined) outgoing["content-type"] = "application/json";

  try {
    return await fetch(buildUrl(path, query), {
      method,
      headers: outgoing,
      body: payload,
      cache,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    // Next signals "render this page per request" by throwing from fetch
    // during the build; that has to reach Next, not become a network error.
    unstable_rethrow(error);
    throw new ApiError(503, NETWORK_ERROR);
  }
}

/** Reads a response as camelCase JSON, throwing `ApiError` for failures. */
export async function readJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }
  if (!response.ok) throw errorFromBody(response.status, parsed);
  return toCamel<T>(parsed);
}

export async function apiFetch<T>(path: string, request?: ApiRequest): Promise<T> {
  return readJson<T>(await apiRaw(path, request));
}
