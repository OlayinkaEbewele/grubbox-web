import type { Naira } from "@/lib/types";

/**
 * new → preparing → ready → picked-up → delivered, or cancelled.
 * "ready" is cooked and waiting for the courier; "picked-up" is handed over.
 */
export type PartnerOrderStatus =
  | "new"
  | "preparing"
  | "ready"
  | "picked-up"
  | "delivered"
  | "cancelled";

export type CourierState =
  | "unassigned"
  | "enroute"
  | "arrived"
  | "delivered"
  | "none";

export interface PartnerOrderItem {
  name: string;
  quantity: number;
  note?: string;
}

export interface PartnerOrder {
  id: string;
  status: PartnerOrderStatus;
  items: PartnerOrderItem[];
  total: Naira;
  courier: CourierState;
  /** Seconds until the courier arrives, while en route. Ticks down. */
  courierEtaSeconds?: number;
  courierName?: string;
  courierPhone?: string;
  /** Countdown to handover. Ticks down once accepted. */
  prepSeconds?: number;
  /**
   * Seconds left to accept a new order before it counts against the
   * acceptance rate. Ticks down; below zero means overdue.
   */
  acceptSeconds?: number;
  /** Why the kitchen turned it down, when it did. */
  rejectReason?: RejectReason;
  /** Seconds until auto-accept fires, while the toggle is on. */
  autoAcceptIn?: number;
  /** Relative timestamp for completed orders. */
  time?: string;
}

/** Quick picks when turning an order down. Shown on cancelled orders too. */
export const REJECT_REASONS = [
  "Item sold out",
  "Kitchen too busy",
  "Closing soon",
  "Can’t make it as ordered",
] as const;
export type RejectReason = (typeof REJECT_REASONS)[number];

/** How long a new order waits for a yes or no before it’s overdue. */
export const ACCEPT_WINDOW_SECONDS = 180;

export const MENU_SECTIONS = ["Mains", "Sides", "Drinks", "Desserts"] as const;
export type MenuSectionName = (typeof MENU_SECTIONS)[number];

/**
 * A choice within an option group, priced as a delta on the dish. Zero is a
 * normal value — "Regular" size costs nothing extra but is still a choice.
 */
export interface MenuOptionChoice {
  id: string;
  name: string;
  priceDelta: Naira;
}

/**
 * A modifier group on a dish. `min`/`max` carry the selection rule:
 * min 1 makes the group required, max 1 makes it a radio rather than
 * checkboxes.
 */
export interface MenuOptionGroup {
  id: string;
  name: string;
  min: number;
  max: number;
  choices: MenuOptionChoice[];
}

export interface PartnerMenuItem {
  /** Stable across renames — options and orders reference this, not the name. */
  id: string;
  name: string;
  price: Naira;
  available: boolean;
  section: MenuSectionName;
  description?: string;
  optionGroups: MenuOptionGroup[];
}

export function isRequired(group: MenuOptionGroup): boolean {
  return group.min > 0;
}

/** "Required · pick 1", "Optional · up to 3" — the rule in one line. */
export function optionRuleLabel(group: MenuOptionGroup): string {
  const prefix = isRequired(group) ? "Required" : "Optional";
  if (group.max === 1) return `${prefix} · pick 1`;
  if (group.min === group.max) return `${prefix} · pick ${group.min}`;
  return `${prefix} · up to ${group.max}`;
}

export interface Payout {
  date: string;
  bank: string;
  amount: Naira;
}

export const INITIAL_PARTNER_ORDERS: PartnerOrder[] = [
  {
    id: "GB-4821",
    status: "new",
    items: [
      { name: "Jollof Rice & Chicken", quantity: 2 },
      { name: "Fried Plantain", quantity: 1, note: "No onions" },
    ],
    total: 6200,
    courier: "unassigned",
    acceptSeconds: 150,
  },
  {
    id: "GB-4819",
    status: "preparing",
    items: [{ name: "Suya Skewers", quantity: 3 }],
    total: 3400,
    courier: "enroute",
    courierEtaSeconds: 240,
    courierName: "Tunde A.",
    courierPhone: "+234 803 555 0142",
    prepSeconds: 260,
  },
  {
    id: "GB-4815",
    status: "preparing",
    items: [
      { name: "Egusi Soup & Pounded Yam", quantity: 2 },
      { name: "Chapman", quantity: 2 },
    ],
    total: 11800,
    courier: "arrived",
    courierName: "Chidi O.",
    courierPhone: "+234 806 555 0178",
    prepSeconds: 70,
  },
  {
    id: "GB-4810",
    status: "delivered",
    items: [
      { name: "Jollof Rice & Chicken", quantity: 1 },
      { name: "Chapman", quantity: 1 },
    ],
    total: 5600,
    courier: "delivered",
    time: "1 hr ago",
  },
  {
    id: "GB-4807",
    status: "delivered",
    items: [
      { name: "Pepper Soup", quantity: 1 },
      { name: "Fried Plantain", quantity: 2 },
    ],
    total: 8900,
    courier: "delivered",
    time: "2 hr ago",
  },
  {
    id: "GB-4802",
    status: "cancelled",
    items: [{ name: "Suya Skewers", quantity: 1 }],
    total: 2700,
    courier: "none",
    time: "3 hr ago",
    rejectReason: "Kitchen too busy",
  },
];

export const INITIAL_PARTNER_MENU: PartnerMenuItem[] = [
  {
    id: "dish-jollof",
    name: "Jollof Rice & Chicken",
    price: 3200,
    available: true,
    section: "Mains",
    description: "Smoky party jollof with grilled chicken.",
    optionGroups: [
      {
        id: "grp-jollof-size",
        name: "Size",
        min: 1,
        max: 1,
        choices: [
          { id: "opt-regular", name: "Regular", priceDelta: 0 },
          { id: "opt-large", name: "Large", priceDelta: 800 },
        ],
      },
      {
        id: "grp-jollof-addons",
        name: "Add-ons",
        min: 0,
        max: 3,
        choices: [
          { id: "opt-extra-chicken", name: "Extra chicken", priceDelta: 1200 },
          { id: "opt-plantain", name: "Fried plantain", priceDelta: 800 },
          { id: "opt-moimoi", name: "Moi moi", priceDelta: 600 },
        ],
      },
    ],
  },
  {
    id: "dish-plantain",
    name: "Fried Plantain",
    price: 800,
    available: true,
    section: "Sides",
    optionGroups: [],
  },
  {
    id: "dish-suya",
    name: "Suya Skewers",
    price: 2500,
    available: true,
    section: "Mains",
    description: "Beef skewers rolled in yaji spice.",
    optionGroups: [
      {
        id: "grp-suya-heat",
        name: "Heat",
        min: 1,
        max: 1,
        choices: [
          { id: "opt-mild", name: "Mild", priceDelta: 0 },
          { id: "opt-medium", name: "Medium", priceDelta: 0 },
          { id: "opt-hot", name: "Hot", priceDelta: 0 },
        ],
      },
    ],
  },
  {
    id: "dish-pepper-soup",
    name: "Pepper Soup",
    price: 3800,
    available: false,
    section: "Mains",
    optionGroups: [],
  },
  {
    id: "dish-chapman",
    name: "Chapman",
    price: 1500,
    available: true,
    section: "Drinks",
    optionGroups: [],
  },
  {
    id: "dish-egusi",
    name: "Egusi Soup & Pounded Yam",
    price: 4200,
    available: true,
    section: "Mains",
    optionGroups: [],
  },
];

export const PAYOUTS: Payout[] = [
  { date: "Aug 1, 2026", bank: "GTBank · 0123456789", amount: 1840200 },
  { date: "Jul 1, 2026", bank: "GTBank · 0123456789", amount: 1620000 },
  { date: "Jun 1, 2026", bank: "GTBank · 0123456789", amount: 1910450 },
];

/**
 * This week and last, Monday first. Today is Sunday and still trading, so
 * its figures are so far, not final — see TODAY_INDEX. Everything on the
 * dashboard (KPIs, deltas, sparklines, chart) is derived from these, so the
 * numbers can’t disagree with each other.
 */
export const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const TODAY_INDEX = 6;

export const WEEK_ORDERS = [17, 20, 14, 24, 27, 32, 8];
export const LAST_WEEK_ORDERS = [15, 18, 16, 21, 23, 28, 21];

/** Gross sales: what customers paid for food, before Grub Box’s commission. */
export const WEEK_SALES: Naira[] = [73300, 86200, 60400, 103500, 116400, 138000, 34500];
export const LAST_WEEK_SALES: Naira[] = [66000, 78000, 70500, 92000, 99000, 121000, 90000];

/** Grub Box’s cut of gross food sales. */
export const COMMISSION_RATE = 0.15;

export const MONTH_EARNINGS: [month: string, value: number][] = [
  ["Mar", 70],
  ["Apr", 85],
  ["May", 60],
  ["Jun", 95],
  ["Jul", 78],
  ["Aug", 100],
];


export type KitchenStatus = "open" | "busy" | "paused";

export const KITCHEN_STATUS: Record<
  KitchenStatus,
  { label: string; short: string; description: string; tone: string; dot: string }
> = {
  open: {
    label: "Open for orders",
    short: "Open",
    description: "Accepting orders normally",
    tone: "bg-[rgba(74,222,128,0.15)] text-success",
    dot: "bg-success",
  },
  busy: {
    label: "Busy · +15 min prep",
    short: "Busy",
    description: "+15 min added to prep time on all items",
    tone: "bg-[rgba(247,200,115,0.15)] text-accent",
    dot: "bg-accent",
  },
  paused: {
    label: "Paused",
    short: "Paused",
    description: "Kitchen overwhelmed? Stop new orders temporarily",
    tone: "bg-[rgba(248,113,113,0.15)] text-danger",
    dot: "bg-danger",
  },
};

export const PARTNER_PROFILE = {
  /** The customer-facing listing this kitchen runs. */
  slug: "bukka-hut",
  name: "Bukka Hut",
  address: "14 Admiralty Way, Lekki Phase 1",
  opens: "9:00 AM",
  closes: "10:00 PM",
  bank: "GTBank · 0123456789",
  rating: 4.9,
  reviews: 312,
  /** Today, from accept to handover. */
  avgPrepMinutes: 14,
  /** The prep window customers are promised. */
  prepTargetMinutes: 15,
  /** Share of the last 7 days’ orders handed over within the prep window. */
  onTimeRate: 0.94,
  /** Net earnings settled but not yet paid out. Paid on the 1st. */
  availableBalance: 238900,
  nextPayoutDate: "Sep 1, 2026",
  earningsThisMonth: 2140600,
};

export function summarizeItems(items: PartnerOrderItem[]): string {
  return items.map((item) => `${item.quantity}× ${item.name}`).join(", ");
}

export function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  return `${String(minutes).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

export function courierLabel(order: PartnerOrder): string {
  switch (order.courier) {
    case "unassigned":
      return "Courier: not assigned yet";
    case "enroute": {
      const minutes = Math.max(1, Math.ceil((order.courierEtaSeconds ?? 0) / 60));
      return `${order.courierName ?? "Courier"}: ${minutes} min away`;
    }
    case "arrived":
      return `${order.courierName ?? "Courier"}: waiting at the counter`;
    case "delivered":
      return "Delivered";
    default:
      return "—";
  }
}

/** An order can only auto-accept when every line is still in stock. */
export function allItemsAvailable(
  order: PartnerOrder,
  menu: PartnerMenuItem[],
): boolean {
  // Orders still carry item names (that's what the customer ordered), so the
  // lookup is by name — but the menu's own identity is its id, so a rename
  // only ever affects matching, never which dish a toggle refers to.
  const availability = new Map(menu.map((item) => [item.name, item.available]));
  return order.items.every((item) => availability.get(item.name) !== false);
}

/**
 * This month's running costs, for the budget donut on the dashboard. Mock,
 * like the rest of this file. Hues are the donut's own five, which stay
 * distinct on the dark surface.
 */
export const KITCHEN_BUDGET: { name: string; amount: Naira; spent: Naira; hue: string }[] = [
  { name: "Ingredients", amount: 720000, spent: 655000, hue: "#3d7bff" },
  { name: "Staff", amount: 450000, spent: 450000, hue: "#c86ff0" },
  { name: "Rent", amount: 250000, spent: 250000, hue: "#ffb224" },
  { name: "Gas & power", amount: 140000, spent: 162500, hue: "#34c759" },
  { name: "Packaging", amount: 95000, spent: 71200, hue: "#38bdf8" },
];

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** Percentage change, rounded. Null when there’s nothing to compare with. */
function change(now: number, before: number): number | null {
  return before > 0 ? Math.round(((now - before) / before) * 100) : null;
}

/**
 * The week so far, and how it compares. Deltas use complete days only
 * (Mon–Sat while Sunday is still trading), so a half-finished today isn’t
 * measured against a whole one.
 */
export function weekSummary() {
  const done = TODAY_INDEX; // days before today are complete
  const orders = sum(WEEK_ORDERS);
  const gross = sum(WEEK_SALES);
  return {
    orders,
    ordersChange: change(sum(WEEK_ORDERS.slice(0, done)), sum(LAST_WEEK_ORDERS.slice(0, done))),
    gross,
    grossChange: change(sum(WEEK_SALES.slice(0, done)), sum(LAST_WEEK_SALES.slice(0, done))),
    commission: Math.round(gross * COMMISSION_RATE),
    net: gross - Math.round(gross * COMMISSION_RATE),
    /** "Mon–Sat": the span the deltas compare. */
    comparedSpan: `${WEEK_DAYS[0]}–${WEEK_DAYS[done - 1]}`,
  };
}
