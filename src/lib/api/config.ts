/**
 * Whether the app talks to the real Grub Box API or runs on the built-in mock
 * data. Set `GRUBBOX_API_URL` (e.g. `https://…/v1`) to switch it on; leave it
 * unset to keep the self-contained demo.
 *
 * `API_ENABLED` is inlined into browser code at build time by next.config, so
 * changing the variable needs a rebuild.
 */
export const API_ENABLED = process.env.NEXT_PUBLIC_API_ENABLED === "1";

/** Server only: the API's base URL without a trailing slash, or null. */
export function apiBaseUrl(): string | null {
  const url = process.env.GRUBBOX_API_URL?.trim();
  return url ? url.replace(/\/+$/, "") : null;
}
