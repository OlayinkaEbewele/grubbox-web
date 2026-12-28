/**
 * The API speaks snake_case; the app speaks camelCase. Everything crossing
 * the boundary goes through these two, so neither side ever sees the other's
 * spelling.
 *
 * Only plain objects and arrays are walked. Keys that are data rather than
 * field names (a map keyed by document slug, say) come through converted too,
 * which is harmless for the slugs the API uses today (`cac`, `id`, `permit`).
 */

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function mapKeys(value: unknown, rename: (key: string) => string): unknown {
  if (Array.isArray(value)) return value.map((item) => mapKeys(item, rename));
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    out[rename(key)] = mapKeys(child, rename);
  }
  return out;
}

export function camelKey(key: string): string {
  return key.replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase());
}

export function snakeKey(key: string): string {
  return key.replace(/[A-Z]/g, (char) => `_${char.toLowerCase()}`);
}

export function toCamel<T = unknown>(value: unknown): T {
  return mapKeys(value, camelKey) as T;
}

export function toSnake<T = unknown>(value: unknown): T {
  return mapKeys(value, snakeKey) as T;
}
