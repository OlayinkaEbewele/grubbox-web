import type { Naira } from "./types";

/** ₦3,200 — grouped, no decimals. */
export function formatNaira(amount: Naira): string {
  return `₦${amount.toLocaleString("en-NG")}`;
}

/** 3,200 — for places where the ₦ is already rendered separately. */
export function formatAmount(amount: Naira): string {
  return amount.toLocaleString("en-NG");
}

/**
 * "7:18 PM". en-NG defaults to a 24-hour clock, which renders midnight as
 * "0:07", so 12-hour is asked for explicitly and the meridiem upper-cased.
 */
export function formatClock(date: Date): string {
  return date
    .toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit", hour12: true })
    .replace(/\b(am|pm)\b/i, (meridiem) => meridiem.toUpperCase());
}

/** "★ 4.7", or "New" for a restaurant without reviews yet. */
export function formatRating(rating: number | null): string {
  return rating === null ? "New" : `★ ${rating}`;
}

/**
 * Lowest possible delivery fee: ₦500 covers the first 3 km. Shown as "from"
 * when the customer's location (and so the real fee) isn't known yet.
 */
export const DELIVERY_FEE_FROM: Naira = 500;

/** "Free delivery", "₦650 delivery", "Delivery from ₦500". */
export function formatDeliveryFee(fee: Naira | null): string {
  if (fee === null) return `Delivery from ${formatNaira(DELIVERY_FEE_FROM)}`;
  return fee === 0 ? "Free delivery" : `${formatNaira(fee)} delivery`;
}

export function pluralize(count: number, singular: string, plural?: string) {
  return count === 1 ? singular : (plural ?? `${singular}s`);
}

/**
 * ₦720k, ₦1.66m — for figures that must fit a small space, like the middle
 * of a donut, where ₦1,655,000 would run over the ring.
 */
export function formatNairaCompact(amount: Naira): string {
  if (amount >= 1_000_000) return `₦${(amount / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}m`;
  if (amount >= 1_000) return `₦${Math.round(amount / 1_000)}k`;
  return formatNaira(amount);
}
