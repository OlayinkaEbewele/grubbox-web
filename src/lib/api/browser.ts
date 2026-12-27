"use client";

import { toCamel, toSnake } from "./case";
import { ApiError, NETWORK_ERROR, errorFromBody } from "./errors";

/**
 * Browser calls to our own route handlers (never to the API directly: the
 * tokens live server-side). Bodies go out snake_case and come back camelCase,
 * and failures throw `ApiError` with the API's message.
 */
export interface BffRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

export async function bff<T = void>(
  path: string,
  { method = "GET", body, headers }: BffRequest = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: {
        accept: "application/json",
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(toSnake(body)) : undefined,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError(0, NETWORK_ERROR);
  }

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

/** The signed-in customer's API calls: `customerApi("/me/addresses")`. */
export function customerApi<T = void>(path: string, request?: BffRequest): Promise<T> {
  return bff<T>(`/api/customer${path.startsWith("/") ? path : `/${path}`}`, request);
}
