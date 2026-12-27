/** Money is kept in whole naira. Nigeria has no circulating subunit, so there
 *  is no minor-unit conversion to get wrong. */
export type Naira = number;

export type PriceLevel = "₦" | "₦₦" | "₦₦₦";

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: Naira;
  /** Null when there’s no photo of this dish — see DishPhoto. */
  image: string | null;
  /** False while the kitchen has it marked sold out. Missing means available. */
  available?: boolean;
}

export interface MenuSection {
  id: string;
  name: string;
  items: MenuItem[];
}

export interface Restaurant {
  /** The API's id (`rst_…`). Missing on the built-in mock data. */
  id?: string;
  slug: string;
  name: string;
  cuisine: string;
  /** First word of `cuisine`, used to pick the card's ambient gradient. */
  cuisineKey: string;
  /** Null until the restaurant has reviews: show "New". */
  rating: number | null;
  reviewCount: string;
  /** Every cuisine it's tagged with, for the cuisine filter. */
  cuisineTags?: string[];
  deliveryTime: string;
  /**
   * Null when it depends on an address we don't know yet: fees are
   * distance-based, so only a known delivery location gives a figure.
   */
  deliveryFee: Naira | null;
  /** Kilometres from the customer, when their location is known. */
  distanceKm?: number | null;
  /** False: outside its delivery radius (pickup only). Null: unknown. */
  deliversToYou?: boolean | null;
  /** Whether it takes orders right now, and if not why and until when. */
  accepting?: {
    now: boolean;
    reason: string | null;
    until: string | null;
  };
  minimumOrder: Naira;
  openHours: string;
  address: string;
  promo?: string;
  /** Whether the kitchen offers collection as well as delivery. */
  pickup: boolean;
  /** 24-hour opening window, used by the "Open now" filter. */
  opensAt: number;
  closesAt: number;
  priceLevel: PriceLevel;
  image: string;
  cover: string;
  menu: MenuSection[];
  /** Cross-sell rail on the detail page. */
  pairings: MenuItem[];
}

export interface CartLine {
  itemId: string;
  name: string;
  price: Naira;
  image: string | null;
  quantity: number;
}

export interface Cart {
  restaurantSlug: string | null;
  /**
   * Kept alongside the slug so the cart can name its kitchen ("2 items from
   * Mama Cass Kitchen") without loading the restaurant list. Optional because
   * carts persisted before it existed don't carry it.
   */
  restaurantName?: string | null;
  lines: CartLine[];
}

/** The slice of a restaurant the cart needs. A full `Restaurant` satisfies it. */
export interface CartRestaurant {
  slug: string;
  name: string;
}

export type Fulfillment = "delivery" | "pickup";

export interface Coupon {
  code: string;
  /** Percentage off the subtotal. */
  percent: number;
  /** Maximum naira the coupon will ever take off. */
  cap: Naira;
}

export interface PaymentMethod {
  id: string;
  label: string;
  icon: string;
}

export type OrderStatus =
  | "confirmed"
  | "preparing"
  | "picked-up"
  | "delivered";

export interface OrderTotals {
  subtotal: Naira;
  discount: Naira;
  deliveryFee: Naira;
  serviceFee: Naira;
  tip: Naira;
  total: Naira;
}
