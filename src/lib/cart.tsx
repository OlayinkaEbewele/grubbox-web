"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { createPersistentStore, useHydrated, useStore } from "@/lib/store";
import type { Cart, CartLine, CartRestaurant, MenuItem, Naira } from "@/lib/types";

const STORAGE_KEY = "grubbox.cart.v1";

const EMPTY_CART: Cart = { restaurantSlug: null, restaurantName: null, lines: [] };

function isCart(value: unknown): value is Cart {
  return (
    typeof value === "object" &&
    value !== null &&
    Array.isArray((value as Cart).lines)
  );
}

const cartStore = createPersistentStore(STORAGE_KEY, EMPTY_CART, isCart);

/**
 * A change that would throw away what's already in the cart, held until the
 * person confirms it. Nothing is written to the cart while this is pending.
 */
export type PendingCartChange =
  | {
      kind: "add";
      /** What the cart holds now, captured for the dialog's copy. */
      current: { restaurantName: string | null; count: number };
      restaurant: CartRestaurant;
      itemName: string;
    }
  | {
      kind: "replace";
      current: { restaurantName: string | null; count: number };
      restaurant: CartRestaurant;
    };

interface CartContextValue {
  cart: Cart;
  lines: CartLine[];
  count: number;
  subtotal: Naira;
  /** False until the persisted cart is available, so screens can hold their
   *  layout rather than flashing an empty state. */
  hydrated: boolean;
  quantityOf(itemId: string): number;
  /**
   * Adds one of `item`. A cart belongs to one restaurant, so adding from a
   * different one asks before clearing the cart rather than doing it silently.
   */
  add(restaurant: CartRestaurant, item: MenuItem): void;
  remove(itemId: string): void;
  setQuantity(itemId: string, quantity: number): void;
  /**
   * Swaps the whole cart for a given set of lines — used by "Reorder". Asks
   * first if that would discard a different cart. `onReplaced` runs once the
   * swap actually happens, and never if the person keeps their cart.
   */
  replaceWith(
    restaurant: CartRestaurant,
    lines: CartLine[],
    onReplaced?: () => void,
  ): void;
  clear(): void;
  /** The change awaiting confirmation, or null. Read by the conflict dialog. */
  pendingChange: PendingCartChange | null;
  confirmPendingChange(): void;
  cancelPendingChange(): void;
}

const CartContext = createContext<CartContextValue | null>(null);

function countOf(cart: Cart): number {
  return cart.lines.reduce((sum, line) => sum + line.quantity, 0);
}

function sameLines(a: CartLine[], b: CartLine[]): boolean {
  return (
    a.length === b.length &&
    a.every((line) =>
      b.some((other) => other.itemId === line.itemId && other.quantity === line.quantity),
    )
  );
}

function addLine(cart: Cart, restaurant: CartRestaurant, item: MenuItem): Cart {
  // Callers only reach here once a cross-restaurant add has been confirmed,
  // so a different restaurant means starting over.
  const lines = cart.restaurantSlug === restaurant.slug ? cart.lines : [];
  const existing = lines.find((line) => line.itemId === item.id);

  return {
    restaurantSlug: restaurant.slug,
    restaurantName: restaurant.name,
    lines: existing
      ? lines.map((line) =>
          line.itemId === item.id ? { ...line, quantity: line.quantity + 1 } : line,
        )
      : [
          ...lines,
          {
            itemId: item.id,
            name: item.name,
            price: item.price,
            image: item.image,
            quantity: 1,
          },
        ],
  };
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const cart = useStore(cartStore);
  const hydrated = useHydrated();

  // The confirmed action lives beside the description the dialog renders, so
  // confirming replays exactly what was asked for.
  const [pending, setPending] = useState<{
    change: PendingCartChange;
    apply: () => void;
  } | null>(null);

  const add = useCallback((restaurant: CartRestaurant, item: MenuItem) => {
    const current = cartStore.getSnapshot();
    const apply = () => cartStore.set(addLine(cartStore.getSnapshot(), restaurant, item));

    const conflicts =
      current.lines.length > 0 && current.restaurantSlug !== restaurant.slug;

    if (!conflicts) {
      apply();
      return;
    }

    setPending({
      change: {
        kind: "add",
        current: { restaurantName: current.restaurantName ?? null, count: countOf(current) },
        restaurant,
        itemName: item.name,
      },
      apply,
    });
  }, []);

  const setQuantity = useCallback((itemId: string, quantity: number) => {
    cartStore.update((current) => {
      const lines =
        quantity <= 0
          ? current.lines.filter((line) => line.itemId !== itemId)
          : current.lines.map((line) =>
              line.itemId === itemId ? { ...line, quantity } : line,
            );

      return lines.length ? { ...current, lines } : EMPTY_CART;
    });
  }, []);

  const remove = useCallback(
    (itemId: string) => setQuantity(itemId, 0),
    [setQuantity],
  );

  const replaceWith = useCallback(
    (restaurant: CartRestaurant, lines: CartLine[], onReplaced?: () => void) => {
      const current = cartStore.getSnapshot();
      const apply = () => {
        // Copy the lines so a caller holding a stored order can't mutate the
        // cart through a shared reference.
        cartStore.set({
          restaurantSlug: restaurant.slug,
          restaurantName: restaurant.name,
          lines: lines.map((line) => ({ ...line })),
        });
        onReplaced?.();
      };

      // Nothing to lose: an empty cart, or one already identical to the order.
      const loses =
        current.lines.length > 0 &&
        !(current.restaurantSlug === restaurant.slug && sameLines(current.lines, lines));

      if (!loses) {
        apply();
        return;
      }

      setPending({
        change: {
          kind: "replace",
          current: { restaurantName: current.restaurantName ?? null, count: countOf(current) },
          restaurant,
        },
        apply,
      });
    },
    [],
  );

  const clear = useCallback(() => cartStore.set(EMPTY_CART), []);

  // Applied outside a state updater: React may run updaters twice in Strict
  // Mode, which would add the item twice.
  const confirmPendingChange = useCallback(() => {
    pending?.apply();
    setPending(null);
  }, [pending]);

  const cancelPendingChange = useCallback(() => setPending(null), []);

  const value = useMemo<CartContextValue>(() => {
    const subtotal = cart.lines.reduce(
      (sum, line) => sum + line.price * line.quantity,
      0,
    );

    return {
      cart,
      lines: cart.lines,
      count: countOf(cart),
      subtotal,
      hydrated,
      quantityOf: (itemId) =>
        cart.lines.find((line) => line.itemId === itemId)?.quantity ?? 0,
      add,
      remove,
      setQuantity,
      replaceWith,
      clear,
      pendingChange: pending?.change ?? null,
      confirmPendingChange,
      cancelPendingChange,
    };
  }, [
    cart,
    hydrated,
    add,
    remove,
    setQuantity,
    replaceWith,
    clear,
    pending,
    confirmPendingChange,
    cancelPendingChange,
  ]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used inside <CartProvider>");
  }
  return context;
}
