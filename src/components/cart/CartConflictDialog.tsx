"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { CartIcon } from "@/components/icons";
import { useCart, type PendingCartChange } from "@/lib/cart";
import { cn } from "@/lib/cn";

function itemsFrom({ count, restaurantName }: PendingCartChange["current"]) {
  const items = `${count} ${count === 1 ? "item" : "items"}`;
  return restaurantName ? `${items} from ${restaurantName}` : items;
}

function copyFor(change: PendingCartChange) {
  const them = change.current.count === 1 ? "it" : "them";
  if (change.kind === "add") {
    return {
      title: "Start a new cart?",
      body: `Your cart has ${itemsFrom(change.current)}. Adding ${change.itemName} from ${change.restaurant.name} will remove ${them}.`,
      confirm: "Start new cart",
    };
  }
  return {
    title: "Replace your cart?",
    body: `Your cart has ${itemsFrom(change.current)}. Reordering will replace ${them} with your ${change.restaurant.name} order.`,
    confirm: "Replace cart",
  };
}

/**
 * Asks before a cart change throws away what's already there — adding from a
 * second restaurant, or reordering over a cart in progress. Mounted once in
 * the root layout; it opens whenever the cart has a change pending.
 */
export function CartConflictDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { pendingChange, confirmPendingChange, cancelPendingChange } = useCart();
  const open = pendingChange !== null;

  // Hold on to the last change so the copy doesn't blank out while the
  // dialog plays its exit transition.
  const [shown, setShown] = useState(pendingChange);
  if (pendingChange && pendingChange !== shown) setShown(pendingChange);

  // showModal() brings focus trapping, page inertness and Escape with it.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const copy = shown ? copyFor(shown) : null;

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        cancelPendingChange();
      }}
      onClose={() => {
        if (open) cancelPendingChange();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) cancelPendingChange();
      }}
      aria-labelledby="cart-conflict-title"
      aria-describedby="cart-conflict-body"
      className={cn(
        "bg-surface border-hairline text-fg m-auto w-[calc(100%-2rem)] max-w-[420px] rounded-[28px] border-2 p-7",
        "backdrop:bg-black/60",
        "opacity-0 transition-[opacity,transform,overlay,display] duration-250 ease-[var(--ease-out-strong)]",
        "transition-discrete scale-95 open:scale-100 open:opacity-100",
        "starting:open:scale-95 starting:open:opacity-0",
      )}
    >
      {copy && (
        <>
          <span className="bg-surface-alt text-primary mb-4 flex size-12 items-center justify-center rounded-2xl">
            <CartIcon />
          </span>
          <h2 id="cart-conflict-title" className="font-display mb-2 text-2xl">
            {copy.title}
          </h2>
          <p id="cart-conflict-body" className="text-fg-subtle mb-6 text-sm leading-relaxed">
            {copy.body}
          </p>
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            {/* Focused first: keeping the cart is the safe answer. */}
            <Button
              variant="outline"
              autoFocus
              onClick={cancelPendingChange}
              className="flex-1"
            >
              Keep current cart
            </Button>
            <Button onClick={confirmPendingChange} className="flex-1">
              {copy.confirm}
            </Button>
          </div>
        </>
      )}
    </dialog>
  );
}
