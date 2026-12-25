export interface SavedAddress {
  id: string;
  icon: string;
  label: string;
  type: string;
  detail: string;
}

export interface SavedPayment {
  id: string;
  kind: "card";
  label: string;
  detail: string;
  /** Card network badge text, e.g. VISA. */
  network?: string;
  badgeClass: string;
}

/**
 * `action` rows open a dialog instead of navigating. Promotions is one screen
 * that never warranted a route of its own.
 */
export const PROFILE_SETTINGS: {
  icon: string;
  label: string;
  href?: string;
  action?: "promotions";
}[] = [
  { icon: "🔔", label: "Notification preferences", href: "/settings/notifications" },
  { icon: "🔒", label: "Privacy & security", href: "/settings/privacy" },
  { icon: "🎟️", label: "Promotions & offers", action: "promotions" },
  { icon: "❓", label: "Help center", href: "/help" },
];

/**
 * Preset avatars. There's no upload pipeline behind this yet, so the picker
 * offers a fixed set rather than pretending a file input would go anywhere.
 */
export const AVATAR_PRESETS = [
  "🧑‍🍳", "🍜", "🌶️", "🥑", "🍕", "🧋", "🍰", "🥘", "🍤", "🧁", "🥗", "🍩",
] as const;

/** Every Nth completed order earns free delivery on the next one. */
export const FREE_DELIVERY_EVERY = 5;

export const FREE_DELIVERY_CAVEAT =
  "Covers the delivery fee only, on orders over ₦2,000. Service fees and tips still apply.";

export function freeDeliveryProgress(totalOrders: number) {
  // No orders yet is the start of the count, not a banked reward.
  if (totalOrders === 0) {
    return { into: 0, remaining: FREE_DELIVERY_EVERY, earned: false };
  }
  const into = totalOrders % FREE_DELIVERY_EVERY;
  // Landing exactly on the boundary means the reward is banked, not pending.
  const remaining = into === 0 ? 0 : FREE_DELIVERY_EVERY - into;
  return { into, remaining, earned: remaining === 0 };
}
