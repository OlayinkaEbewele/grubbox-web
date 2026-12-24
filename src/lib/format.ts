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
