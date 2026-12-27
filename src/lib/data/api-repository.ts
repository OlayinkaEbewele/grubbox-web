import { cache } from "react";
import { apiFetch } from "@/lib/api/server";
import { isApiError } from "@/lib/api/errors";
import { formatClock } from "@/lib/format";
import type { MenuItem, MenuSection, PriceLevel, Restaurant } from "@/lib/types";
import type { DishHit, RestaurantRepository, SearchResults } from "./index";

/**
 * The catalogue from the Grub Box API, mapped onto the app's own
 * `Restaurant` shape so no screen has to know where it came from.
 * Server-side only: pages call it while rendering.
 */

interface ApiMenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  image: string | null;
  available: boolean;
}

interface ApiRestaurant {
  id: string;
  slug: string;
  name: string;
  cuisine: string;
  cuisineTags: string[];
  rating: number | null;
  reviewCount: number;
  deliveryTimeMinutes: { min: number; max: number };
  minimumOrder: number;
  distanceKm: number | null;
  deliveryFeeEstimate: number | null;
  deliversToYou: boolean | null;
  pickup: boolean;
  priceLevel: PriceLevel;
  address: string;
  area: string | null;
  image: string;
  cover: string | null;
  promo: string | null;
  hours: { timezone: string; today: { opens: string; closes: string }[] };
  accepting: { now: boolean; reason: string | null; until: string | null };
  description?: string | null;
  menu?: { id: string; name: string; items: ApiMenuItem[] }[];
  pairings?: ApiMenuItem[];
}

interface ApiPage<T> {
  items: T[];
  nextCursor: string | null;
}

interface ApiSearch {
  restaurants: ApiRestaurant[];
  dishes: {
    item: ApiMenuItem;
    restaurant: { slug: string };
    section: { id: string; name: string };
  }[];
}

/** "1.1k" for 1,100 reviews, as the mock data spelled them. */
function compactCount(count: number): string {
  if (count < 1000) return String(count);
  return `${(count / 1000).toFixed(1).replace(/\.0$/, "")}k`;
}

/** "11:00" → "11:00 AM"; "00:00" → "12:00 AM". */
function clockLabel(time: string): string {
  const [hours, minutes] = time.split(":").map(Number);
  const date = new Date(2000, 0, 1, hours, minutes);
  return formatClock(date);
}

function hourOf(time: string | undefined, fallback: number): number {
  const hour = time ? parseInt(time, 10) : NaN;
  return Number.isNaN(hour) ? fallback : hour;
}

function toItem(item: ApiMenuItem): MenuItem {
  return {
    id: item.id,
    name: item.name,
    description: item.description ?? "",
    price: item.price,
    image: item.image,
    available: item.available,
  };
}

function toRestaurant(api: ApiRestaurant): Restaurant {
  const today = api.hours?.today ?? [];
  const { min, max } = api.deliveryTimeMinutes;
  const menu: MenuSection[] = (api.menu ?? []).map((section) => ({
    id: section.id,
    name: section.name,
    items: section.items.map(toItem),
  }));

  return {
    id: api.id,
    slug: api.slug,
    name: api.name,
    cuisine: api.cuisineTags.length > 0 ? api.cuisineTags.join(" · ") : api.cuisine,
    cuisineKey: api.cuisine.split(" ")[0] ?? api.cuisine,
    cuisineTags: api.cuisineTags,
    rating: api.rating,
    reviewCount: compactCount(api.reviewCount),
    deliveryTime: min === max ? `${min} min` : `${min}-${max} min`,
    deliveryFee: api.deliveryFeeEstimate,
    distanceKm: api.distanceKm,
    deliversToYou: api.deliversToYou,
    accepting: api.accepting,
    minimumOrder: api.minimumOrder,
    openHours:
      today.length === 0
        ? "Closed today"
        : today.map((range) => `${clockLabel(range.opens)} – ${clockLabel(range.closes)}`).join(", "),
    opensAt: hourOf(today[0]?.opens, 0),
    closesAt: hourOf(today[today.length - 1]?.closes, 0),
    address: api.area && !api.address.includes(api.area) ? `${api.address}, ${api.area}` : api.address,
    promo: api.promo ?? undefined,
    pickup: api.pickup,
    priceLevel: api.priceLevel,
    image: api.image,
    cover: api.cover ?? api.image,
    menu,
    pairings: (api.pairings ?? []).map(toItem),
  };
}

/** Every page of the list. The catalogue is small; the cap is a safety net. */
async function listAll(query: Record<string, string> = {}): Promise<Restaurant[]> {
  const out: Restaurant[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 20; page++) {
    const data: ApiPage<ApiRestaurant> = await apiFetch<ApiPage<ApiRestaurant>>(
      "/restaurants",
      { query: { ...query, cursor } },
    );
    out.push(...data.items.map(toRestaurant));
    cursor = data.nextCursor;
    if (!cursor) break;
  }
  return out;
}

/**
 * One fetch per restaurant per request, however many places ask (the page
 * and its metadata both do).
 */
const bySlug = cache(async (slug: string): Promise<Restaurant | null> => {
  try {
    const api = await apiFetch<ApiRestaurant>(`/restaurants/${encodeURIComponent(slug)}`);
    return toRestaurant(api);
  } catch (error) {
    if (isApiError(error) && error.status === 404) return null;
    throw error;
  }
});

export const apiRepository: RestaurantRepository = {
  list() {
    return listAll();
  },

  bySlug,

  search(query: string) {
    const q = query.trim();
    return q ? listAll({ q }) : listAll();
  },

  async searchAll(query: string): Promise<SearchResults> {
    const q = query.trim();
    if (!q) return { query, restaurants: await listAll(), dishes: [] };

    // Dish hits carry only a sliver of their restaurant; the cards need the
    // whole thing, so join them against the list.
    const [results, all] = await Promise.all([
      apiFetch<ApiSearch>("/search", { query: { q } }),
      listAll(),
    ]);
    const bySlug = new Map(all.map((restaurant) => [restaurant.slug, restaurant]));

    const dishes: DishHit[] = [];
    for (const hit of results.dishes) {
      const restaurant = bySlug.get(hit.restaurant.slug);
      if (!restaurant) continue;
      dishes.push({ item: toItem(hit.item), restaurant, sectionName: hit.section.name });
    }

    return { query, restaurants: results.restaurants.map(toRestaurant), dishes };
  },
};
