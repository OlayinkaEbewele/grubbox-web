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
