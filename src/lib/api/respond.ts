import { NextResponse } from "next/server";
import { apiBaseUrl } from "./config";
import { ApiError, isApiError } from "./errors";

/** Helpers shared by the route handlers under `app/api`. */

export const SIGNED_OUT = new ApiError(401, {
  code: "UNAUTHENTICATED",
  message: "Please sign in to continue.",
});

export function errorResponse(error: unknown): NextResponse {
  if (isApiError(error)) {
    return NextResponse.json(error.toJSON(), { status: error.status });
  }
  console.error(error);
  return NextResponse.json(
    { error: { code: "SERVER_ERROR", message: "Something went wrong. Please try again." } },
    { status: 500 },
  );
}

/** 404 for every BFF route while the app runs on mock data. */
export function apiDisabled(): NextResponse | null {
  if (apiBaseUrl()) return null;
  return NextResponse.json(
    { error: { code: "NOT_FOUND", message: "Not found." } },
    { status: 404 },
  );
}

export async function readBody<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new ApiError(400, { code: "BAD_REQUEST", message: "The request wasn’t valid JSON." });
  }
}

/**
 * Passes an API response through as it is (status, JSON body), dropping
 * hop-by-hop and auth headers. Bodies stay snake_case; the browser helper
 * converts them.
 */
export async function passThrough(response: Response): Promise<NextResponse> {
  const headers = new Headers();
  for (const name of ["content-type", "retry-after", "etag", "location"]) {
    const value = response.headers.get(name);
    if (value) headers.set(name, value);
  }
  const body = response.status === 204 ? null : await response.arrayBuffer();
  return new NextResponse(body, { status: response.status, headers });
}
