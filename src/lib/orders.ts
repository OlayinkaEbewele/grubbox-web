"use client";

import { useMemo } from "react";
import { useAuth } from "@/lib/auth";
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
  couponCode: string | null;
  instructions: string;
  /** ISO timestamp of when the order was placed. */
  placedAt: string;
  /** Minutes from `placedAt` until the promised handover. */
  etaMinutes: number;
  status: OrderStatus;
  /**
   * The account that placed it. Orders share one browser store, so this is
   * what keeps one person's history from showing up under another's sign-in.
   * Orders saved before it existed have none and belong to nobody.
   */
  customerEmail?: string;
}

function normalise(email: string): string {
  return email.trim().toLowerCase();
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
  draft: Omit<Order, "id" | "placedAt" | "status" | "customerEmail"> & {
    customerEmail: string;
  },
): Order {
  const order: Order = {
    ...draft,
    customerEmail: normalise(draft.customerEmail),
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
  const email = session ? normalise(session.email) : null;

  return useMemo(
    () => (email ? all.filter((order) => order.customerEmail === email) : NO_ORDERS),
    [all, email],
  );
}

/** One of the signed-in person's orders. Null for anyone else's, or signed out. */
export function useOrder(id: string): Order | null {
  return useOrders().find((order) => order.id === id) ?? null;
}

export const useOrdersHydrated = useHydrated;
