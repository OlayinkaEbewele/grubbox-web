"use client";

import { useEffect, useMemo, useState } from "react";
import { accountIdOf, normaliseEmail, useAuth } from "@/lib/auth";
import { createPersistentStore, useHydrated, useStore } from "@/lib/store";
import type {
  CartLine,
  Fulfillment,
  OrderStatus,
  OrderTotals,
} from "@/lib/types";

const STORAGE_KEY = "grubbox.orders.v1";

export interface Order {
  id: string;
  restaurantSlug: string;
  restaurantName: string;
  restaurantAddress: string;
  lines: CartLine[];
  totals: OrderTotals;
  fulfillment: Fulfillment;
  paymentMethodId: string;
  /** What the customer picked, as they saw it: "💳 Visa ending in 4242". */
  paymentLabel?: string;
  couponCode: string | null;
  instructions: string;
  /** ISO timestamp of when the order was placed. */
  placedAt: string;
  /** Minutes from `placedAt` until the promised handover. */
  etaMinutes: number;
  status: OrderStatus;
  /**
   * Where it's going, exactly as checkout showed it. Null for pickup. Orders
   * saved before this existed have none, and say so rather than guess.
   */
  deliveryAddress?: DeliveryAddress | null;
  /**
   * The account that placed it. Orders share one browser store, so this is
   * what keeps one person's history from showing up under another's sign-in.
   * Orders saved before it existed have none and belong to nobody.
   */
  customerEmail?: string;
  /**
   * The account id. Preferred over the email, which the person can change.
   * Orders from before accounts had ids fall back to matching the email.
   */
  customerId?: string;
}

export interface DeliveryAddress {
  /** "Current location · Lekki Phase 1", "Home · Lekki Phase 1". */
  label: string;
  /** The line a rider reads: "12 Ajose Adeogun St, Victoria Island". */
  line: string;
}

const NO_ORDERS: Order[] = [];

function isOrderList(value: unknown): value is Order[] {
  return Array.isArray(value);
}

const orderStore = createPersistentStore(STORAGE_KEY, NO_ORDERS, isOrderList);

/** Short, human-readable, and unique enough for a mock backend. */
function generateOrderId(): string {
  const random = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `GB-${random}`;
}

export function createOrder(
  draft: Omit<
    Order,
    "id" | "placedAt" | "status" | "customerEmail" | "customerId"
  > & {
    customerEmail: string;
    customerId: string;
  },
): Order {
  const order: Order = {
    ...draft,
    customerEmail: normaliseEmail(draft.customerEmail),
    id: generateOrderId(),
    placedAt: new Date().toISOString(),
    status: "confirmed",
  };

  orderStore.update((orders) => [order, ...orders]);
  return order;
}

/**
 * The signed-in person's orders, newest first. Empty when signed out, and
 * during hydration — pair with `useOrdersHydrated`.
 */
export function useOrders(): Order[] {
  const all = useStore(orderStore);
  const { session } = useAuth();
  const accountId = accountIdOf(session);
  const email = session ? normaliseEmail(session.email) : null;

  return useMemo(
    () =>
      accountId
        ? all.filter((order) =>
            order.customerId
              ? order.customerId === accountId
              : order.customerEmail === email,
          )
        : NO_ORDERS,
    [all, accountId, email],
  );
}

/** One of the signed-in person's orders. Null for anyone else's, or signed out. */
export function useOrder(id: string): Order | null {
  return useOrders().find((order) => order.id === id) ?? null;
}

export const useOrdersHydrated = useHydrated;

// --- progress ----------------------------------------------------------------
//
// Nothing moves orders along in a mock backend, so every screen derives an
// order's stage from the clock with this one function. Before it existed the
// confirmation, list, detail and tracking screens each guessed on their own
// and disagreed — and tracking ticked off steps timed in the future.

export type OrderStageKey =
  | "placed"
  | "preparing"
  | "on-the-way"
  | "delivered"
  | "ready";

export interface OrderStage {
  key: OrderStageKey;
  label: string;
  /** When the stage starts — actual if it has, expected if it hasn't. */
  at: Date;
  /** The stage has been reached. */
  reached: boolean;
  /** The stage the order is in right now. */
  current: boolean;
}

export interface OrderProgress {
  stages: OrderStage[];
  current: OrderStage;
  /** Still in flight: delivery or pickup hasn't happened yet. */
  active: boolean;
  /** When it arrives (delivery) or is ready (pickup). */
  arrivesAt: Date;
  /** Whole minutes until `arrivesAt`, never below zero. */
  minutesLeft: number;
}

/** When each stage starts, in minutes after the order is placed. */
function schedule(order: Order): [OrderStageKey, string, number][] {
  const eta = order.etaMinutes;
  // The kitchen picks an order up within a couple of minutes.
  const preparing = Math.min(2, eta);

  if (order.fulfillment === "pickup") {
    return [
      ["placed", "Order placed", 0],
      ["preparing", "Preparing", preparing],
      ["ready", "Ready for pickup", eta],
    ];
  }

  return [
    ["placed", "Order placed", 0],
    ["preparing", "Preparing", preparing],
    // Cooking takes most of the window; the ride is the last stretch.
    ["on-the-way", "On the way", Math.max(preparing, Math.round(eta * 0.6))],
    ["delivered", "Delivered", eta],
  ];
}

export function orderProgress(order: Order, now: number): OrderProgress {
  const placed = new Date(order.placedAt).getTime();
  // A real backend saying it's done outranks the clock.
  const finished = order.status === "delivered";

  const reachedFlags = schedule(order).map(
    ([, , offset]) => finished || placed + offset * 60_000 <= now,
  );
  const currentIndex = Math.max(0, reachedFlags.lastIndexOf(true));

  const stages = schedule(order).map(([key, label, offset], index) => ({
    key,
    label,
    at: new Date(placed + offset * 60_000),
    reached: reachedFlags[index],
    current: index === currentIndex,
  }));

  const last = stages[stages.length - 1];
  const active = !last.reached;

  return {
    stages,
    current: stages[currentIndex],
    active,
    arrivesAt: last.at,
    minutesLeft: active ? Math.max(0, Math.ceil((last.at.getTime() - now) / 60_000)) : 0,
  };
}

/**
 * The current time, refreshed every `intervalMs` so screens showing order
 * progress move on without a reload.
 */
export function useNow(intervalMs = 15_000): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);

  return now;
}
