import { authedRaw, CUSTOMER } from "@/lib/api/session";
import { apiDisabled, errorResponse, passThrough, SIGNED_OUT } from "@/lib/api/respond";

/**
 * Forwards the browser's calls for the signed-in customer to the API, adding
 * their access token. `/api/customer/me/addresses` → `/v1/me/addresses`.
 *
 * Only customer areas are reachable: auth has its own handlers, and partner,
 * admin and dev routes are never forwarded with a customer token.
 */
const ALLOWED = new Set([
  "me",
  "restaurants",
  "search",
  "cuisines",
  "delivery-areas",
  "geo",
  "checkout",
  "orders",
  "uploads",
  "files",
  "realtime",
]);

/** Request headers the API cares about that the browser may set. */
const FORWARDED_HEADERS = ["idempotency-key", "if-match"];

async function forward(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const disabled = apiDisabled();
  if (disabled) return disabled;

  const { path } = await params;
  if (!ALLOWED.has(path[0] ?? "") || path.some((part) => part === ".." || part === ".")) {
    return Response.json({ error: { code: "NOT_FOUND", message: "Not found." } }, { status: 404 });
  }

  try {
    const url = new URL(request.url);
    const headers: Record<string, string> = {};
    for (const name of FORWARDED_HEADERS) {
      const value = request.headers.get(name);
      if (value) headers[name] = value;
    }
    const hasBody = request.method !== "GET" && request.method !== "HEAD";
    const rawBody = hasBody ? await request.text() : undefined;

    const response = await authedRaw(
      CUSTOMER,
      `/${path.map(encodeURIComponent).join("/")}`,
      {
        method: request.method,
        query: Object.fromEntries(url.searchParams),
        headers,
      },
      rawBody || undefined,
    );
    if (!response) return errorResponse(SIGNED_OUT);
    return passThrough(response);
  } catch (error) {
    return errorResponse(error);
  }
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
