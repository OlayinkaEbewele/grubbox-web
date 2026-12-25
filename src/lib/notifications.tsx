"use client";

import { useCallback, useMemo } from "react";
import { useAccountId, useAuth } from "@/lib/auth";
import { formatNaira, pluralize } from "@/lib/format";
import { useOrders, type Order } from "@/lib/orders";
import {
  createAccountStore,
  updateAccountValue,
  useAccountValue,
  useHydrated,
} from "@/lib/store";

export type NotificationKind = "order" | "promo" | "account";

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  /** ISO time it happened. Missing for a welcome on an older session. */
  at?: string;
  href?: string;
}

const WELCOME_ID = "welcome";

/**
 * Built from what actually happened on the account: a welcome when it was
 * created, then one entry per order. The demo feed this replaces told every
 * new sign-up their rider was 8 minutes away with an order they never placed.
 */
function buildFeed(
  orders: Order[],
  name: string | null,
  joinedAt: string | undefined,
): AppNotification[] {
  const fromOrders = orders.map((order): AppNotification => {
    const count = order.lines.reduce((sum, line) => sum + line.quantity, 0);
    return {
      id: `order-${order.id}`,
      kind: "order",
      title: `Order placed with ${order.restaurantName}`,
      body: `${count} ${pluralize(count, "item")} · ${formatNaira(order.totals.total)}. Open it to follow along.`,
      at: order.placedAt,
      href: `/orders/${order.id}/track`,
    };
  });

  return [
    ...fromOrders,
    {
      id: WELCOME_ID,
      kind: "account",
      title: name ? `Welcome to Grub Box, ${name.split(" ")[0]}` : "Welcome to Grub Box",
      body: "Order updates and offers will show up here. Start by finding something to eat.",
      at: joinedAt,
      href: "/browse",
    },
  ];
}

export function formatAgo(minutes: number): string {
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  const days = Math.floor(minutes / 1440);
  return days === 1 ? "Yesterday" : `${days}d ago`;
}

type ReadIds = string[];

const NONE: ReadIds = [];

function isReadIds(value: unknown): value is ReadIds {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

/** Which ids each account has read, so the badge survives a reload. */
const readStore = createAccountStore("grubbox.notifications.read.v2", NONE, isReadIds);

interface NotificationsValue {
  notifications: AppNotification[];
  unreadCount: number;
  hydrated: boolean;
  isRead(id: string): boolean;
  markRead(id: string): void;
  markAllRead(): void;
}

export function useNotifications(): NotificationsValue {
  const accountId = useAccountId();
  const { session } = useAuth();
  const orders = useOrders();
  const readIds = useAccountValue(readStore, accountId);
  const hydrated = useHydrated();

  const name = session?.name ?? null;
  const joinedAt = session?.joinedAt;
  const notifications = useMemo(
    () => (accountId ? buildFeed(orders, name, joinedAt) : []),
    [accountId, orders, name, joinedAt],
  );

  const markRead = useCallback(
    (id: string) => {
      updateAccountValue(readStore, accountId, (current) =>
        current.includes(id) ? current : [...current, id],
      );
    },
    [accountId],
  );

  const markAllRead = useCallback(() => {
    updateAccountValue(readStore, accountId, () =>
      notifications.map((n) => n.id),
    );
  }, [accountId, notifications]);

  return {
    notifications,
    // Before hydration the count is 0, so the badge never flashes a number the
    // server couldn't have known.
    unreadCount: hydrated
      ? notifications.filter((n) => !readIds.includes(n.id)).length
      : 0,
    hydrated,
    isRead: (id) => readIds.includes(id),
    markRead,
    markAllRead,
  };
}
