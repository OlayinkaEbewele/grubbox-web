# Grub Box backend API guideline

The contract the backend needs to fulfil for the web app in this repo to work for real. The frontend currently runs on mock data and `localStorage`; every endpoint below replaces one of those, and section 11 maps each mock to its endpoint.

The point is behaviour, not just shape. Most of the bugs this app has had came from rules being decided in the browser (prices, sold-out dishes, auto-accept, "pause"), so section 4 lists what the **server must own** and the client must only display.

**Contents**

1. Conventions
2. Authentication and accounts
3. The order lifecycle
4. Business rules the server owns
5. Customer API
6. Partner (restaurant) API: businesses, branches and their staff
7. Grub Box staff (internal admin)
8. Courier and dispatch (what the web app needs from it)
9. Realtime events
10. Files, payments and outbound messages
11. Frontend integration map
12. Build order
13. Decisions

---

## 1. Conventions

| Topic | Rule |
|---|---|
| Base URL | `https://api.grubbox.ng/v1`. Version in the path; breaking changes go to `/v2`. |
| Format | JSON, UTF-8. **snake_case** everywhere on the wire: field names (`delivery_fee`, `placed_at`), query parameters (`open_now`), realtime event payloads, and enum values (`pending_acceptance`, `picked_up`). Error codes are UPPER_SNAKE (`BELOW_MINIMUM_ORDER`). The frontend's own types stay camelCase (`src/lib/types.ts`); its API client converts at the boundary, so the backend never emits camelCase. Where this guideline names a frontend hook or type (`usePartnerKyc`, `MenuOptionGroup`), that's a pointer into this repo, not an API name. |
| Money | **Integer naira** (`Naira = number`). No kobo, no floats, no formatted strings. The frontend formats. Round with half-up (`Math.round`) wherever a percentage applies. |
| Time | ISO 8601 in UTC (`2026-08-30T13:05:00Z`). Durations as integers with the unit in the name: `eta_minutes`, `accept_seconds_left`. Restaurant-local times (opening hours) as `"HH:mm"` plus the restaurant's IANA zone (`Africa/Lagos`). |
| IDs | Opaque strings. Orders also carry a human `code` (`GB-4821`) shown to people. Restaurants are addressed by `slug` in public URLs. |
| Lists | Cursor pagination: `?limit=20&cursor=…` → `{ "items": [...], "next_cursor": "…" \| null }`. |
| Errors | Always `{ "error": { "code": "BELOW_MINIMUM_ORDER", "message": "Human sentence", "details": { … } } }` with a correct HTTP status. The `code` is the contract; the frontend keys copy and behaviour off it. Codes used in this document are listed inline. |
| Validation | `422` with `details.fields: { "account_number": "A Nigerian account number is 10 digits." }`. The frontend already writes messages in this voice; send yours ready to show. |
| Idempotency | `Idempotency-Key` header required on anything that charges or creates an order: `POST /orders`, payments, top-ups, withdrawals. Same key → same response, no second effect. |
| Concurrency | Partner order actions send the version they acted on (`If-Match: "<order.version>"`). A stale action gets `409 ORDER_CHANGED` with the current order, so two tablets can't both accept, or reject an order the courier already took. |
| Rate limits | `429` with `Retry-After`. Strict on auth, OTP and password reset. |

---

## 2. Authentication and accounts

There are **three separate account types**. The frontend already keeps the first two apart on purpose (`src/lib/auth.tsx` vs `src/lib/partner.tsx`): signing out of one must not sign you out of the other, and a customer session must never open a kitchen. The third, Grub Box's own staff, has its own app and API (section 7).

| Account | Who | Session |
|---|---|---|
| Customer | People ordering food | Customer token |
| Partner user | A restaurant business's owner **and its staff** (branch managers, kitchen, finance; section 6.11) | Partner token; access to the business or each branch comes from a membership with a role |
| Grub Box staff | Grub Box employees: support, verification, finance, partnerships, dispatch, marketing, admins (section 7) | Admin token from company single sign-on with required two-step verification; `/admin` only |

**Sessions: backend-for-frontend (decided).** The browser never holds an API token. It talks only to the web app's own Next.js server, which holds the tokens and calls the API on its behalf:

```
Browser ──(session cookie, same origin)──► Next.js server ──(Authorization: Bearer)──► API
```

- **Browser:** one opaque session id in a `__Host-` cookie: `HttpOnly; Secure; SameSite=Lax; Path=/`. A script injected into a page can't read it, and there is no token in `localStorage` or JavaScript memory to steal.
- **Next.js server:** keeps the access token (15 minutes) and refresh token server-side, in an encrypted session store keyed by that id; refreshes them; forwards calls with `Authorization: Bearer`. It also blocks cross-site requests by checking the `Origin` header on every non-GET.
- **API:** authenticates **bearer tokens only**. No cookies, no CORS, no CSRF tokens. The mobile apps will use the same tokens later (stored in the iOS Keychain / Android Keystore).
- **Realtime:** browsers can't attach the bearer token to a WebSocket, so the Next.js server asks `POST /realtime/tickets` for a single-use ticket valid 60 seconds, and the browser connects with it.
- **Logout** deletes the server-side session and revokes the refresh token at the API.

Partner sign-in has a **Keep me signed in** box:
- ticked → the session cookie and refresh token last 30 days;
- unticked → the session cookie has no `Max-Age`, so it ends when the browser closes (but carries across tabs), and the refresh token expires after 12 hours at most. The frontend currently fakes this with its own cookie; this replaces it.

**Passwords.** Minimum 8 characters (the sign-up form already enforces it). Hash with Argon2id. Reset by emailed single-use link, **15-minute expiry**; using it signs out every other session. Reset requests always return `202` whether or not the email exists (the UI already says "If … has an account, a reset link is on its way").

### Customer auth

| Method | Path | Notes |
|---|---|---|
| POST | `/auth/signup` | `{ name, email, phone, password }`. Email normalised (trim, lowercase). `409 EMAIL_TAKEN`. |
| POST | `/auth/login` | `{ email, password }`. `401 INVALID_CREDENTIALS` (never say which part was wrong). |
| POST | `/auth/oauth/google`, `/auth/oauth/apple` | ID token in, session out. Creates the account on first use. |
| POST | `/auth/logout` | Revokes the refresh token. |
| POST | `/auth/refresh` | Rotates the refresh token. |
| POST | `/auth/password/forgot` | `{ email }` → always `202`. |
| POST | `/auth/password/reset` | `{ token, password }`. |
| GET | `/me` | `{ id, name, email, phone, avatar, joined_at }`. Matches `Session` in `src/lib/auth.tsx`. |
| PATCH | `/me` | Name, phone, avatar. Changing email requires re-verification. |
| DELETE | `/me` | Account deletion (privacy settings page). Anonymise orders, keep financial records. |

### Partner auth

| Method | Path | Notes |
|---|---|---|
| POST | `/partner/auth/signup` | Creates the **business**, its **first branch** and the **owner** in one step, and returns a session. No waiting for approval to see the dashboard. Body: `{ restaurant_name, owner_name, email, phone, password, city, cuisine }`; the business and first branch both take `restaurant_name` until renamed. `409 EMAIL_TAKEN` (the form then offers "Sign in instead"). The branch starts in `verification: "not_started"`. More branches are added from the dashboard (section 6). |
| POST | `/partner/auth/login` | `{ email, password, remember }`. `401 INVALID_CREDENTIALS` → the form shows "There's no restaurant account for that email". |
| POST | `/partner/auth/logout`, `/partner/auth/refresh`, `/partner/auth/password/forgot`, `/partner/auth/password/reset` | As for customers. |
| POST | `/partner/auth/otp/request` | `{ phone }` → always `202`. Sends a 6-digit code by SMS. For staff who have **no email** (section 6.11). |
| POST | `/partner/auth/otp/verify` | `{ phone, code, remember }` → session. Code valid 5 minutes, 5 attempts, then a new code is needed. Resend allowed after 60 s; at most 5 codes per phone per hour (`429`). Phone numbers stored in E.164 (`+2348031234567`). |
| POST | `/partner/auth/reauth` | `{ password }`, or `{ phone, code }` for phone-only users → `{ reauth_token, expires_at }` (5 minutes). Required before sensitive actions (section 6.11). |
| GET | `/partner/me` | `{ user: { id, name, email \| null, phone, sign_in: "password" \| "phone_otp" }, businesses: [{ id, name, role: "owner" \| "finance" \| null, permissions: […], branches: [{ id, slug, name, logo, verification, role: "manager" \| "kitchen" \| null, permissions: ["orders.view", …] }] }] }`. Each branch's `permissions` already merge any business-wide role, so the frontend reads one list per branch. An owner sees every branch; a manager sees only the branches they're assigned to. Owners and staff sign in through the same endpoints. |

Staff don't sign up: they join through an invitation sent by email or SMS (`/partner/invitations/{token}`, section 6.11).

The demo kitchen ("Try Bukka Hut demo") **stays in the frontend (decided)**: it runs on the mock data already in this repo and never calls the API, so the backend needs nothing for it.

---

## 3. The order lifecycle

Today the two sides use **different status lists** (customer: `confirmed | preparing | picked-up | delivered`; partner: `new | preparing | ready | picked-up | delivered | cancelled`) and the customer side derives progress from the clock (`src/lib/orders.ts`). The backend should hold **one** status per order, record a timestamp for every transition, and let each surface map it.

```
                    ┌──────────── cancelled (by customer | restaurant | system, reason)
                    │
placed ──► pending_acceptance ──► accepted ──► ready ──► picked_up ──► delivered
  (payment ok)        (≤ 180 s)    (preparing)          (courier)
                                                └──────► collected      (pickup orders)
```

| Server status | Partner UI | Customer UI | Who moves it |
|---|---|---|---|
| `pending_payment` | (hidden) | "Confirming payment" | Payment webhook |
| `pending_acceptance` | New, accept timer | Order placed | Kitchen or auto-accept |
| `accepted` | Preparing, handover timer | Preparing | Kitchen marks ready |
| `ready` | Ready for pickup | Preparing / Ready (pickup) | Courier handover |
| `picked_up` | With courier | On the way | Courier delivers |
| `delivered` / `collected` | Delivered | Delivered | Courier / kitchen |
| `cancelled` | Cancelled + reason | Cancelled + reason, refund state | Anyone allowed, see below |

**Every order carries:**

```jsonc
{
  "id": "ord_…", "code": "GB-4821", "version": 7,
  "status": "accepted",
  "restaurant": { "id": "…", "slug": "bukka-hut", "name": "Bukka Hut", "address": "…" },
  "customer": { "first_name": "Ada", "phone_masked": "+234 80• ••• 1234" },   // partner view only gets this much
  "fulfillment": "delivery",                                                    // | "pickup"
  "delivery_address": { "label": "Home · Lekki Phase 1", "line": "12 Ajose Adeogun St", "lat": 6.44, "lng": 3.47 },
  "instructions": "Please call when you arrive.",
  "lines": [{ "item_id": "…", "name": "Jollof Rice & Chicken", "quantity": 2, "unit_price": 3200,
              "options": [{ "group": "Size", "choice": "Large", "price_delta": 500 }], "note": "No pepper" }],
  "totals": { "subtotal": 7400, "discount": 740, "delivery_fee": 800, "service_fee": 100, "tip": 740, "total": 8300 },
  "coupon_code": "GRUB10",
  "payment": { "method": "card", "label": "💳 Visa ending in 4242", "status": "captured" },
  "timeline": { "placed_at": "…", "accepted_at": "…", "ready_at": null, "picked_up_at": null, "delivered_at": null, "cancelled_at": null },
  "accept_by": "…",              // pending_acceptance only
  "handover_by": "…",            // accepted only; moves when the kitchen asks for more time
  "eta_at": "…",                 // customer-facing arrival / ready time
  "courier": { "state": "enroute", "name": "Tunde A.", "phone_proxy": "+234…", "eta_seconds": 240, "location": { "lat": …, "lng": … } },
  "cancellation": null          // { "by": "restaurant", "reason": "Kitchen too busy", "refund": "full" }
}
```

**Transition rules**
- **Accept window: 180 seconds** (`ACCEPT_WINDOW_SECONDS`). If nobody accepts, the server auto-rejects with `by: "system", reason: "Restaurant didn't respond"`, refunds the customer, notifies both sides, and counts it against the acceptance rate. Today the UI shows "Overdue" counting up forever; the server must end it.
- **Prep window: default 15 minutes** from acceptance (`PREP_WINDOW` 900 s), configurable per restaurant. `handover_by = accepted_at + prep_minutes`. "Need more time" extends it and re-quotes the customer's ETA.
- **Reject reasons** are a fixed list: `Item sold out`, `Kitchen too busy`, `Closing soon`, `Can't make it as ordered` (`REJECT_REASONS`). A rejection counts against the acceptance rate.
- **No partial acceptance (decided).** An order is accepted whole or rejected whole. If one dish has run out, the kitchen rejects with `Item sold out`; the customer gets a full refund and a "reorder without it" prompt. The sold-out switch should be flipped at the same time, so the next order can't include it.
- **Handover** is only allowed once the courier is `arrived` (the UI disables it until then; the server must refuse it too: `409 COURIER_NOT_ARRIVED`).
- **Customer cancel**: free until `accepted`; after that, only through support.
- Every transition is appended to an **event log** (`order_events`) with actor and time. Metrics (section 6.8) are computed from it, not from mutable fields.

---

## 4. Business rules the server owns

The browser may show these, but must never be the one deciding them.

| Rule | Value today (frontend) | Server behaviour |
|---|---|---|
| **Totals** | `src/lib/pricing.ts` | Recompute on every quote and on order creation; ignore any price the client sends. |
| Discount | `min(cap, round(subtotal × percent / 100))` | Same. Coupons: `BESTPRICE` 8% cap ₦1,000 · `GRUB10` 10% cap ₦800 · `WELCOME5` 5% cap ₦1,500. If several apply, the UI picks the one that saves most (`bestCoupon`); the server should validate the chosen one and may suggest the best. |
| **Delivery fee** | Flat per restaurant; **waived on pickup** | **Distance-based (decided).** Road distance from the restaurant's saved location (section 6.2) to the delivery location, from a maps API (fall back to straight-line distance × 1.3 if it's down). `fee = base + per_km × max(0, distance − included_km)`, rounded **up** to the nearest ₦50, capped at `max_fee`. Values live in config per city; a starting point is ₦500 base covering 3 km, ₦100 per extra km, cap ₦2,500. Beyond the restaurant's `delivery_radius_km` → `422 OUTSIDE_DELIVERY_RADIUS`. Still waived on pickup and on the free-delivery loyalty order. The quote returns `delivery: { distance_km, fee, base, per_km_charge }` so the checkout can explain it. |
| Service fee | Flat **₦100** (`SERVICE_FEE`) | Same, from config. |
| Tip | Percentage of **food subtotal only** (0/10/15/20%), never of fees | Same. 100% to the courier; record separately. |
| Total | `max(0, subtotal − discount + delivery + service + tip)` | Same. |
| **Minimum order** | Per restaurant, food subtotal **before** fees and discounts; `0` = none; max **₦50,000** (`MAX_MINIMUM_ORDER`) | Reject `422 BELOW_MINIMUM_ORDER` with `{ minimum, subtotal, short_by }`. |
| **One kitchen per cart** | Enforced by the cart UI | An order's lines must all belong to one restaurant. |
| **Sold out** | Partner toggles "Sold out today", but **customers can still order it** today | Unavailable items are flagged in the menu response and rejected at quote/order: `409 ITEM_UNAVAILABLE` with the item ids. "Sold out today" resets at the restaurant's closing time. |
| **Kitchen accepting orders** | Open / Busy / Paused (15 / 30 / 60 min, reopens by itself) only changes a label today | `paused` or outside opening hours → the restaurant shows "Closed" / "Back at 1:30 PM" and new orders get `409 RESTAURANT_NOT_ACCEPTING`. `busy` adds `busy_extra_minutes` to prep time and the quoted ETA: **15 by default (decided)**, and each restaurant can set its own (5–60) in settings or when switching to Busy. The **server** reopens a timed pause. |
| **Opening hours** | Free text on the partner side; `opensAt`/`closesAt` integers on the customer side | Weekly schedule + closures (section 6.3). "Open now" filters and order acceptance both read it. |
| **Delivery area** | 9 named areas (Lagos: Lekki Phase 1, Victoria Island, Ikoyi, Yaba, Surulere, Ikeja; Abuja: Wuse, Maitama, Garki); outside **25 km** of the nearest = out of service | Validate the delivery address at quote/order: `422 OUTSIDE_SERVICE_AREA`. |
| **Auto-accept** | Runs **in the browser tab**: if the tab is closed, nothing is accepted | Runs on the server: accept a new order after 2 s if all items are in stock, the kitchen has fewer than `max_concurrent` orders in `accepted`+`ready`, and the local hour is within `[start_hour, end_hour)`. Defaults 4 / 10:00 / 21:00. When it holds back, the order stays pending and the reason is exposed (`auto_accept.hold` on the kitchen resource, section 6.4). |
| **Commission** | 15% of food subtotal (`COMMISSION_RATE`) | Per-restaurant rate, stored on each order at the time it's placed (so a rate change doesn't rewrite history). Net = subtotal − commission. Define precisely whether discounts funded by Grub Box reduce the base (section 13). |
| **Payouts** | Monthly on the 1st, **and** a Withdraw button | **Both (decided):** an automatic payout on the 1st of whatever available balance is left, plus on-demand withdrawals in between. Both only ever go to the verified payout account, and both draw from one ledger, so nothing is paid twice. See 6.8. |
| **Free delivery loyalty** | Every 5th order (`FREE_DELIVERY_EVERY`) | Count completed orders server-side; apply the waiver in the quote. |
| **Verification gate** | A restaurant must be verified before it takes orders | `verification !== "verified"` → hidden from the customer catalogue; orders refused. A saved, pin-confirmed location is also required (delivery fees and dispatch start from it). Instant at launch, reviewed later (6.1). |

---

## 5. Customer API

### 5.1 Catalogue and search

| Method | Path | Notes |
|---|---|---|
| GET | `/restaurants` | Filters: `q`, `cuisine`, `open_now`, `pickup`, `price_level`, `lat`+`lng` (sort by distance, hide restaurants whose delivery radius doesn't reach), `sort=recommended\|rating\|delivery_time\|delivery_fee`, cursor. Only verified restaurants. When signed in and no `lat`/`lng` is sent, the customer's saved location (5.4) is used. Each restaurant carries `delivery_fee_estimate` and `distance_km` for that location, or `null` without one (the card then says "Delivery fee at checkout"). |
| GET | `/restaurants/{slug}` | Full detail incl. menu (below). `404 RESTAURANT_NOT_FOUND`. |
| GET | `/search?q=` | Restaurants **and** dishes together, as `SearchResults` / `DishHit` in `src/lib/data/index.ts`: dish hits carry their restaurant and section. Name matches rank before description matches. |
| GET | `/cuisines` | Filter chips (today a fixed list). |
| GET | `/delivery-areas` | The served areas with centre points. |
| POST | `/geo/resolve` | `{ lat, lng }` → `{ area, city, line, outside_service_area }` (replaces `nearestArea` in `src/lib/location.tsx`). |

**Restaurant (customer view)**, extends `Restaurant` in `src/lib/types.ts`:

```jsonc
{
  "slug": "bukka-hut", "name": "Bukka Hut", "cuisine": "Nigerian", "rating": 4.9, "review_count": 312,
  "delivery_time_minutes": { "min": 25, "max": 35 }, "minimum_order": 2000,
  "distance_km": 3.8, "delivery_fee_estimate": 600,          // for the customer's location; null when unknown. The quote is the final word.
  "pickup": true, "price_level": "₦₦", "address": "14 Admiralty Way, Lekki Phase 1",
  "image": "https://cdn…", "cover": "https://cdn…", "promo": "10% off with GRUB10",
  "hours": { "timezone": "Africa/Lagos", "today": [{ "opens": "09:00", "closes": "22:00" }] },
  "accepting": { "now": false, "reason": "paused", "until": "2026-08-30T13:30:00Z" },   // drives "Back at 1:30 PM"
  "menu": [{ "id": "sec_…", "name": "Mains", "items": [{
      "id": "itm_…", "name": "Jollof Rice & Chicken", "description": "…", "price": 3200, "image": "https://cdn…" | null,
      "available": true,
      "option_groups": [{ "id": "grp_…", "name": "Size", "min": 1, "max": 1,
                         "choices": [{ "id": "chc_…", "name": "Large", "price_delta": 500 }] }]
  }]}],
  "pairings": [ /* menu items for the cross-sell rail */ ]
}
```

Note `review_count` is a **number** (the frontend's `reviewCount` is currently a pre-formatted string), and the frontend's `deliveryTime` string becomes the structured `delivery_time_minutes` range. The customer menu needs `option_groups`; partner menu items already have them (`MenuOptionGroup` in `src/lib/data/partner.ts`) but the customer `MenuItem` type doesn't yet.

### 5.2 Checkout

The cart can stay client-side. The server **prices** it.

| Method | Path | Notes |
|---|---|---|
| POST | `/checkout/quote` | Body: `{ restaurant_slug, lines: [{ item_id, quantity, choice_ids[], note }], fulfillment, delivery_address_id \| delivery_address, coupon_code?, tip_percent }`. Returns repriced `lines`, `totals`, applicable coupons with their saving, `eta_minutes`, and **problems** without failing the whole call: `BELOW_MINIMUM_ORDER`, `ITEM_UNAVAILABLE`, `RESTAURANT_NOT_ACCEPTING`, `OUTSIDE_SERVICE_AREA`, `OUTSIDE_DELIVERY_RADIUS`, `COUPON_INVALID`, `COUPON_EXPIRED`, `OPTION_REQUIRED`. Call it whenever the cart or options change. |
| GET | `/checkout/addons?restaurant_slug=` | The "add something?" extras (today a fixed `CHECKOUT_ADDONS` list). |

### 5.3 Orders

| Method | Path | Notes |
|---|---|---|
| POST | `/orders` | Same body as the quote + `payment_method_id` + `instructions` (drop-off presets are just text). **Requires `Idempotency-Key`.** Re-runs every check in 5.2; any problem → `409`/`422` with the code. Returns the order (`pending_payment` or `pending_acceptance`) and, for card/transfer, the payment step (section 10). |
| GET | `/orders` | Mine, newest first, cursor. Summary fields only. |
| GET | `/orders/{id}` | Full order (section 3). Only the owner: someone else's id → `404`, never `403` (don't confirm it exists). |
| GET | `/orders/{id}/tracking` | `{ status, stages: [{ key, label, at, reached, current }], eta_at, courier }`. Mirrors `OrderProgress` in `src/lib/orders.ts`, which today is calculated from the clock. Subscribe for live updates (section 9). |
| POST | `/orders/{id}/cancel` | Allowed until `accepted`; refunds. |
| POST | `/orders/{id}/reorder` | Returns cart lines with current prices and availability. |
| GET | `/orders/{id}/receipt` | PDF or HTML receipt (email receipts setting). |

### 5.4 Profile, addresses, payment methods, wallet

| Method | Path | Notes |
|---|---|---|
| GET / PUT | `/me/location` | The customer's **current delivery location**, what the header shows ("Delivery to · Lekki Phase 1"): `{ area, city, line, lat, lng, outside_service_area, source: detected\|manual\|address, address_id?, updated_at }` (`StoredLocation` in `src/lib/location.tsx`). Saved on the account, so it follows the customer to another device and drives the catalogue's distances and fee estimates. Signed-out visitors keep it in the browser; the frontend `PUT`s it on sign-in. |
| GET / DELETE | `/me/location/history` | Recently used locations for the picker. Kept only while the `location_history` setting is on; turning the setting off deletes it. |
| GET / POST | `/me/addresses` | `{ id, label, type (House\|Office\|Apartment\|Other), icon, detail, lat, lng, is_default }` (`SavedAddress`). Geocode on save; flag out-of-area addresses. Choosing a saved address sets `/me/location` with `source: "address"`. |
| PATCH / DELETE | `/me/addresses/{id}` | |
| PUT | `/me/addresses/{id}/default` | |
| GET | `/me/payment-methods` | `{ id, kind: "card", network: VISA\|MASTERCARD\|VERVE, last4, expiry, label }`. **Never store card numbers.** Cards are added through the payment provider's hosted flow and kept as provider tokens. The current "add card" form collects details the backend must not receive. |
| POST | `/me/payment-methods/setup` | Starts the provider's card-tokenisation flow; the webhook saves the card. |
| DELETE | `/me/payment-methods/{id}` | |
| GET | `/me/wallet` | `{ balance, transactions: [...] }`. |
| POST | `/me/wallet/top-ups` | `{ amount }` (presets ₦2,000 / 5,000 / 10,000 / 20,000) → payment step. Credited only by webhook. **Idempotency-Key.** |

### 5.5 Offers, Grub Pass, loyalty

| Method | Path | Notes |
|---|---|---|
| GET | `/offers` | `{ code, title, detail, expires_at, terms: { percent, cap, minimum_subtotal, restaurant_ids? } }` (`Offer` in `src/lib/data/promotions.ts`). |
| GET | `/me/loyalty` | `{ completed_orders, free_delivery_every: 5, next_free_in }`. |
| GET | `/grub-pass` · POST `/me/grub-pass` · DELETE `/me/grub-pass` | ₦2,500/month subscription; free delivery over ₦2,000 at participating kitchens. Recurring billing via provider. |

### 5.6 Favourites, reviews, notifications, settings

| Method | Path | Notes |
|---|---|---|
| GET | `/me/favourites` | Restaurant summaries. |
| PUT / DELETE | `/me/favourites/{slug}` | Idempotent. |
| POST | `/orders/{id}/review` | `{ rating 1–5, tags[], comment }`. Tags from a fixed list: `Food was hot`, `Arrived early`, `Well packaged`, `Order was correct`, `Friendly rider`, `Great value`. Only after `delivered`/`collected`, once per order: `409 ALREADY_REVIEWED`. Updates the restaurant's rating. |
| GET | `/restaurants/{slug}/reviews` | Paginated, with any restaurant reply. |
| GET | `/me/notifications` | `{ id, kind: order\|promo\|account, title, body, at, href, read }` (`AppNotification`). Today they're generated in the browser from local orders. |
| POST | `/me/notifications/read` | `{ ids }` or `{ all: true }`. |
| POST / DELETE | `/me/devices` | Push tokens (web push now, mobile apps later). |
| GET / PATCH | `/me/settings` | `order_updates`, `promotions`, `new_restaurants`, `sms_updates`, `email_receipts`, `share_activity`, `personalised_ads`, `location_history` (`AccountSettings`). The backend must **respect** these when sending. |

### 5.7 Help and support

| Method | Path | Notes |
|---|---|---|
| GET | `/help/articles?q=&category=` | Categories: `orders`, `payments`, `account`, `restaurants`, `riders`, `safety`. |
| POST | `/support/conversations` | Optionally linked to an order. |
| GET / POST | `/support/conversations/{id}/messages` | Live chat; new messages over realtime (section 9). |

---

## 6. Partner (restaurant) API

#### Businesses and branches (decided)

A restaurant company is a **business** with one or more **branches**:

```
Business "Bukka Hut Ltd"            ← one owner · CAC registration · payout account · all-branch money
 ├─ Branch "Bukka Hut Lekki"        ← its own listing, location, menu, hours, food permit, manager(s), kitchen staff
 └─ Branch "Bukka Hut Ikeja"        ← …
```

- **Customers only ever see branches.** Each branch is its own listing with its own slug, menu, hours, location and delivery radius; "restaurant" in sections 3–5 means a branch.
- **One owner per business.** The owner sees and runs every branch, sees money **across all branches** (each branch and the total), and alone controls the payout account, verification of the business and adding or closing branches.
- **Managers run branches.** A manager is assigned to one or more branches and sees **only those**: their orders, menu, settings, staff, and that branch's sales and earnings. They never see other branches, the business totals, the balance or the payout account.

**Paths.** Branch routes: `/partner/restaurants/{rid}/…`, written `/partner/r/{rid}` below (`rid` = branch id). Business routes: `/partner/businesses/{bid}/…`, written `/partner/b/{bid}`. The caller needs an active membership that **covers** that branch or business **and** the permission the endpoint needs (table in section 6.11). No covering membership → `404` (don't reveal it exists); missing permission → `403 MISSING_PERMISSION`.

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET / PATCH | `/partner/b/{bid}` | owner | Business name, legal name, RC number, contact email. |
| GET | `/partner/b/{bid}/branches` | owner, finance | Every branch with status, verification, today's orders and sales. |
| POST | `/partner/b/{bid}/branches` | `branches.manage` | `{ name, city, cuisine, copy_menu_from?: rid }` → a new branch with its own verification (permit + location still needed; the business documents and payout account carry over). |
| POST | `/partner/r/{rid}/close` / `reopen` | `branches.manage` + reauth | Closing hides the branch and refuses orders; history and earnings stay. A business keeps at least one branch. |

**Who sees what, in short.** Kitchen staff get orders, kitchen status and sold-out switches at their branches. Managers add the menu, hours, settings, the branch's money and its kitchen staff. Finance sees money across the business. Only the owner touches the payout account, business verification, branches and ownership.

### 6.1 Verification (KYC)

New restaurants land on an empty dashboard with a setup pop-up: three documents, then a payout account (`OnboardingDialog`, `usePartnerKyc`). With branches, verification splits in two: what belongs to the **business** is done once, and what belongs to each **branch** is done per branch. The backend also needs the branch's **location** (6.2), which the pop-up doesn't ask for yet.

| Done | What | Why there |
|---|---|---|
| Once per business | CAC / business registration (`cac`), owner's valid ID (`id`), payout account | One company, one owner, one bank account |
| Once per branch | Food handling permit (`permit`), confirmed location | Permits are issued per premises; fees and dispatch start from each branch |

| Method | Path | Notes |
|---|---|---|
| GET | `/partner/b/{bid}/verification` | `{ status: not_started\|in_progress\|submitted\|verified\|rejected\|suspended, mode: instant\|reviewed, documents: { cac, id: { file_name, uploaded_at, status, rejection_reason? } }, payout_account }`. Owner only. |
| GET | `/partner/r/{rid}/verification` | The branch's own status plus what it inherits: `{ status, business_status, documents: { permit }, location_set, steps_left }`. The banner's "N steps left" reads `steps_left` (business steps count only while unfinished). |
| POST | `/partner/b/{bid}/verification/documents/{slug}` | `slug` = `cac` or `id`. Upload via presigned URL (section 10). Images or PDF, ≤ 10 MB. Replaces any earlier file. |
| POST | `/partner/r/{rid}/verification/documents/permit` | The branch's food handling permit. Owner, or a manager of that branch. |
| GET | `/banks` | Nigerian banks with codes (the UI offers Access, First Bank, GTBank, Kuda, Moniepoint, OPay, Stanbic IBTC, UBA, Wema, Zenith). |
| GET | `/banks/resolve?bank_code=&account_number=` | Returns the account name from the bank (NIBSS / provider). Use it to **prefill and confirm** the account name, instead of trusting what's typed. |
| PUT | `/partner/b/{bid}/payout-account` | `{ bank_code, account_number (10 digits), account_name }`. Owner only, with reauth. `422` on a mismatch with the resolved name. Every branch's earnings go here. Changing it emails the owner and starts a 24-hour payout hold (6.8). It's the most abusable field in the product. |
| POST | `/partner/r/{rid}/verification/submit` | A branch goes live when the business part is verified **and** the branch has its permit and confirmed location (`422 VERIFICATION_INCOMPLETE` with what's missing). The first submit also submits the business part. What happens next depends on `verification_mode` (config, per city if needed). See below. |

**Instant now, reviewed later (decided).** Build both paths now so switching is a config change, not a migration:

- **`instant` (launch):** submit → `verified` straight away; the restaurant can open its kitchen. Documents are still stored and land in an ops queue to be checked afterwards. If a check fails, ops move the branch to `suspended` (a bad permit) or the whole business (bad CAC or ID): hidden from customers, new orders refused, payouts and withdrawals held, the owner emailed the reason. Fixing the document and resubmitting returns it to `verified`.
- **`reviewed` (final form):** submit → `submitted`; a reviewer approves (`verified`) or rejects (`rejected`, with a reason per document). The frontend will need a "We're checking your documents" state and a way to replace a rejected document; today's pop-up goes straight to "verified".
- **Ops side:** reviews, approvals, rejections and suspensions are done by Grub Box staff through the admin API (section 7.5).

### 6.2 Restaurant profile and settings

| Method | Path | Notes |
|---|---|---|
| GET / PATCH | `/partner/r/{rid}` | `name`, `description`, `cuisine_tags`, `logo`, `cover`, `pickup`, `delivery_radius_km` (1–25), `minimum_order` (0–50,000), `prep_minutes_default` (default 15), `busy_extra_minutes` (default 15, 5–60). Today only `minimum_order` saves; the rest of Settings resets on reload. |
| GET / PUT | `/partner/r/{rid}/location` | The restaurant's **saved address and position**: `{ line, area, city, lat, lng, place_id, pickup_notes, pin_confirmed_at }`. Geocoded on save, then the owner **confirms a pin on a map**, because a geocoder can be a street off, and distance-based delivery fees and courier dispatch both start from this point. Required to go live. Changing it later is audited, emails the owner, and never re-prices past orders. Permission `restaurant.edit`. |

### 6.3 Opening hours

| Method | Path | Notes |
|---|---|---|
| GET / PUT | `/partner/r/{rid}/hours` | `{ timezone: "Africa/Lagos", weekly: { mon: [{ opens: "09:00", closes: "22:00" }], … } }`. Multiple ranges per day allowed (lunch break); a range may cross midnight. |
| GET / POST / DELETE | `/partner/r/{rid}/closures` | `{ from, to, reason }` for holidays and repairs. |

### 6.4 Kitchen status and auto-accept

| Method | Path | Notes |
|---|---|---|
| GET | `/partner/r/{rid}/kitchen` | `{ status: open\|busy\|paused\|closed, paused_until, busy_extra_minutes, within_hours, auto_accept: { enabled, max_concurrent, start_hour, end_hour, hold: null \| "Outside your auto-accept hours (10:00–21:00)" \| "2 orders already in the kitchen — your limit is 2" } }`. |
| PUT | `/partner/r/{rid}/kitchen/status` | `{ status: "open" }`, `{ status: "busy", extra_minutes?: 5–60 }` (defaults to the restaurant's `busy_extra_minutes`, 15 unless changed), or `{ status: "paused", minutes: 15 \| 30 \| 60 }`. Server sets `paused_until` and **reopens on its own**. A pause always has an end. |
| PUT | `/partner/r/{rid}/kitchen/auto-accept` | `{ enabled, max_concurrent (1–10), start_hour, end_hour }`. The `hold` text is produced by the same check that does the accepting, so what the owner reads is what the kitchen does. |

### 6.5 Menu

| Method | Path | Notes |
|---|---|---|
| GET | `/partner/r/{rid}/menu` | Sections and items with `available`, `option_groups`, `image`. |
| POST / PATCH / DELETE | `/partner/r/{rid}/menu/sections[/{id}]` | Today the sections are fixed (`Mains`, `Sides`, `Drinks`, `Desserts`); make them editable and orderable. |
| PUT | `/partner/r/{rid}/menu/sections/order` | `{ ids: [] }`. |
| POST | `/partner/r/{rid}/menu/items` | `{ section_id, name, description, price, image, option_groups: [{ name, min, max, choices: [{ name, price_delta }] }] }`. Validate `0 ≤ min ≤ max ≤ choices.length`. **This is the endpoint a new restaurant needs first**: today "Add dish" goes to a missing page. |
| PATCH / DELETE | `/partner/r/{rid}/menu/items/{id}` | Soft-delete: past orders still reference the item. Price changes don't touch existing orders (lines store `unit_price`). |
| PUT | `/partner/r/{rid}/menu/items/{id}/availability` | `{ available: false, until: "end_of_day" \| ISO \| null }`. `end_of_day` = the restaurant's closing time ("Sold out today"). Pushes to customers immediately (section 9). |

### 6.6 Orders

| Method | Path | Notes |
|---|---|---|
| GET | `/partner/r/{rid}/orders/live` | Everything in `pending_acceptance`, `accepted`, `ready`, sorted by urgency: pending by `accept_by`, then ready, then preparing by `handover_by` (the dashboard's order). |
| GET | `/partner/r/{rid}/orders` | History: `status`, `from`, `to`, `q` (code or item), cursor. Includes `cancellation.reason` ("Rejected: Kitchen too busy"). |
| GET | `/partner/r/{rid}/orders/{id}` | Full order **minus** customer PII beyond first name, masked phone and drop-off area. |
| POST | `…/orders/{id}/accept` | `{ prep_minutes? }`. `If-Match`. `409 ORDER_CHANGED` / `409 ACCEPT_WINDOW_EXPIRED`. |
| POST | `…/orders/{id}/reject` | `{ reason ∈ REJECT_REASONS, note? }`. Refund + customer notification. |
| POST | `…/orders/{id}/ready` | → `ready`. |
| POST | `…/orders/{id}/handover` | → `picked_up`. `409 COURIER_NOT_ARRIVED`. |
| POST | `…/orders/{id}/extend` | `{ minutes: 5 \| 10 \| 15 }`. Moves `handover_by` and the customer ETA; limit how often. |
| POST | `…/orders/{id}/undo` | Reverts the last kitchen action (`ready`, `reject`) within **10 seconds**, if nothing downstream happened. |
| POST | `…/orders/{id}/issues` | `{ type: courier_late \| courier_no_show \| item_problem \| other, note }` → support ticket. |
| GET | `…/orders/{id}/receipt` | Printable kitchen ticket (today's "Print receipt" is a dead link). |

**Courier contact.** The UI has a "Call Tunde" button. Expose a **proxy/masked number** (`courier.phone_proxy`), never the courier's personal number, and expire it when the order ends.

### 6.7 Dashboard summary

One call for the overview so the cards can't disagree (they used to: the chart summed to 580 while the card said 142).

| Method | Path | Notes |
|---|---|---|
| GET | `/partner/r/{rid}/dashboard` | One branch, everything below in one response. Money fields (`week.gross/commission/net`) need `metrics.view`; `payout` is included only for the owner and finance (it's business-wide), and omitted for managers. |
| GET | `/partner/b/{bid}/dashboard` | **All branches** (owner, finance): the same shape summed across branches, plus `branches: [{ id, name, orders, gross, net, orders_change_pct, rating, kitchen_status }]` so the owner can compare them, and `payout`. Kitchen health is averaged, weighted by orders. |

```jsonc
{
  "kitchen_health": {
    "avg_prep_minutes_today": 14, "prep_target_minutes": 15,
    "on_time_rate_7d": 0.94,                                  // handed over by handover_by
    "rating": 4.9, "review_count": 312,
    "acceptance_rate_7d": 0.97
  },
  "menu": { "on_sale": 5, "total": 6 },
  "week": {
    "days": [{ "date": "2026-08-24", "orders": 17, "gross": 74200, "complete": true }, …],   // Mon → today; today complete=false
    "last_week": [{ "date": "2026-08-17", "orders": 15, "gross": 66100 }, …],
    "orders": 142, "gross": 612300, "commission": 91845, "net": 520455,
    "orders_change_pct": 11, "gross_change_pct": 8,
    "compared_span": "Mon–Sat"                              // complete days only; null change when no complete day yet
  },
  "peak_hours": { "from": "13:00", "to": "14:30" },         // computed, not fixed text
  "payout": { "next_date": "2026-09-01", "pending": 238900, "account": "GTBank · 0123456789" }
}
```

**Comparison rule:** compare only **complete days** against the same days last week; today is partial and excluded from percentages (the chart draws it hollow, "Today, so far"). `orders_change_pct` is `null` when there is no complete day yet (Monday morning), and the UI then hides the arrow.

For a new restaurant every figure is zero or `null`, and the UI shows its empty states.

### 6.8 Earnings and payouts

| Method | Path | Notes |
|---|---|---|
Money is earned **per branch** and paid out **per business** (one payout account). So there are two levels:

**Branch earnings** (owner; finance; a manager for their own branches): what the branch made.

| Method | Path | Notes |
|---|---|---|
| GET | `/partner/r/{rid}/earnings/summary` | `{ net_this_month, gross_this_month, commission_this_month, commission_rate, orders_this_month }`. No balance and no payout details: those are business-wide. |
| GET | `/partner/r/{rid}/earnings/monthly?months=6` | Net per month for this branch (Monthly earnings chart). |
| GET | `/partner/r/{rid}/statements?month=2026-08&format=csv\|pdf` | Per-order lines for this branch: subtotal, discount (and who funded it), commission, net, refunds and adjustments. |

**Business money** (owner and finance only): the balance, payouts and withdrawals for all branches together.

| Method | Path | Notes |
|---|---|---|
| GET | `/partner/b/{bid}/earnings/summary` | `{ available_balance, settling, next_payout_date, next_payout_estimate, net_this_month, by_branch: [{ id, name, net_this_month, settling }], withdrawal: { minimum, fee, can_withdraw, reason } }`. |
| GET | `/partner/b/{bid}/earnings/monthly?months=6` | Net per month, total and per branch. |
| GET | `/partner/b/{bid}/payouts` | Both kinds in one list: `{ id, kind: automatic\|withdrawal, requested_at, paid_at, amount, fee, account, status: scheduled\|processing\|paid\|failed, reference, requested_by, by_branch: [{ id, amount }] }`. |
| POST | `/partner/b/{bid}/withdrawals` | `{ amount }`. Permission `payouts.withdraw` + reauth + `Idempotency-Key`. Goes only to the verified payout account; the body can't name another. |
| GET | `/partner/b/{bid}/statements?month=2026-08&format=csv\|pdf` | All branches, with a branch column, plus every payout and withdrawal. |

**Automatic payouts and withdrawals together (decided).** Both are entries in one ledger per business, with every entry tagged with the branch it came from:

- **Settling → available.** An order's net earnings settle once it can no longer be refunded in the normal course (e.g. 24 hours after delivery); until then they sit in `settling`. Only `available_balance` can be paid out.
- **Withdraw any time** in between: at least a minimum (e.g. ₦5,000), one in flight at a time (`409 WITHDRAWAL_IN_PROGRESS`), amount ≤ available (`422 INSUFFICIENT_BALANCE`). Whether withdrawals carry a fee is a pricing call; the field is there either way.
- **On the 1st**, the automatic payout sends whatever is still available. If that's below the minimum, it rolls into next month rather than paying out a trivial amount.
- **Held while the business is `suspended`** (6.1), or while a payout-account change is less than 24 hours old: `409 PAYOUTS_HELD` with the reason. That 24-hour hold limits the damage if someone takes over the owner's login and changes the account. A single suspended branch only holds that branch's share.
- Failed transfers return the money to `available_balance` and email the owner and finance members.

### 6.9 Budget (owner's own bookkeeping)

The Earnings page has an "August budget" donut with planned vs spent per category (`KITCHEN_BUDGET`). It's the owner's own planning, not Grub Box money.

| Method | Path | Notes |
|---|---|---|
| GET / PUT | `/partner/r/{rid}/budgets/{yyyy-mm}` | `{ categories: [{ id, name, hue, amount }] }`. |
| GET / POST / DELETE | `/partner/r/{rid}/budgets/{yyyy-mm}/expenses` | `{ category_id, amount, date, note }`. `spent` per category = sum. |

Low priority; it can stay client-side until the core works.

### 6.10 Reviews

| Method | Path | Notes |
|---|---|---|
| GET | `/partner/r/{rid}/reviews` | Filter by rating, with order code and tags. |
| PUT | `/partner/r/{rid}/reviews/{id}/reply` | One public reply per review. |

### 6.11 Staff accounts

A restaurant business is run by more than its owner: a manager at each branch, cooks at the pass, an accountant doing the books. Each person gets **their own login**, so the kitchen can take orders without seeing the bank account, a branch manager can't see other branches, and every action is traceable to a person.

**Model.** A *partner user* is a person with a name and a phone number, and **an email only if their role needs one** (below). A *membership* gives a user a role, either across a **business** (`owner`, `finance`) or at specific **branches** (`manager`, `kitchen`). A manager covering two branches holds the manager role at both. Sign-up (`POST /partner/auth/signup`) creates the user, the business, its first branch and the `owner` membership; **every other membership comes from an invitation**: there is no way to sign up "into" an existing business.

#### Roles and permissions

| Role | Scope | Who | Sees money |
|---|---|---|---|
| `owner` | The whole business, **exactly one** | The person who owns the company | Every branch and the business total; balance, payouts, withdrawals |
| `manager` | The branches they're assigned to | Runs a branch day to day | Their branches' sales and earnings only |
| `kitchen` | The branches they're assigned to | Cooks, counter staff | None |
| `finance` | The whole business | Accountant, bookkeeper | Every branch and the business total; can withdraw |

Roles are fixed bundles of permissions. The server checks **permissions**, not role names, on every endpoint, so roles can change later without touching endpoint code. A permission only applies inside the role's scope: a manager's `earnings.view` covers their branches and nothing else, and a request on any other branch gets `404`. A request without the permission gets `403 MISSING_PERMISSION` with `details.permission`.

| Permission | What it unlocks | owner | manager | kitchen | finance |
|---|---|:-:|:-:|:-:|:-:|
| `orders.view` | Live feed, order history, order detail | ✓ | ✓ | ✓ | ✓ |
| `orders.act` | Accept, reject, ready, handover, extend, undo, report an issue | ✓ | ✓ | ✓ | |
| `kitchen.status` | Open / Busy / Pause | ✓ | ✓ | ✓ | |
| `menu.availability` | "Sold out today" switches | ✓ | ✓ | ✓ | |
| `kitchen.auto_accept` | Auto-accept on/off and its rules | ✓ | ✓ | | |
| `menu.edit` | Add, edit, delete dishes, sections, prices, photos | ✓ | ✓ | | |
| `restaurant.edit` | Branch profile, location, hours, closures, minimum order | ✓ | ✓ | | |
| `reviews.reply` | Reply to reviews | ✓ | ✓ | | |
| `metrics.view` | Branch dashboard KPIs, week chart, sales cards | ✓ | ✓ | | ✓ |
| `earnings.view` | Branch earnings, monthly chart, branch statements | ✓ | ✓ | | ✓ |
| `budget.edit` | Branch budget and expenses | ✓ | ✓ | | ✓ |
| `business.finance` | All-branches dashboard, business balance, payout history, business statements | ✓ | | | ✓ |
| `payouts.withdraw` | Request a withdrawal (always to the verified account) | ✓ | | | ✓ |
| `payout_account.manage` | Change the payout bank account | ✓ | | | |
| `verification.manage` | Business documents (CAC, owner ID) | ✓ | | | |
| `verification.branch` | A branch's food permit | ✓ | ✓ | | |
| `staff.manage` | Invite, change roles, remove, see staff sessions | ✓ | ✓ ¹ | | |
| `audit.view` | Audit log | ✓ | ✓ ² | | |
| `branches.manage` | Add, rename, close and reopen branches | ✓ | | | |
| `ownership.transfer` | Hand the business to someone else | ✓ | | | |

¹ A manager can invite and manage **`kitchen` staff at their own branches** only. Managers and finance are appointed by the owner. Nobody can change their own role.
² Their branches' entries only.

**Email: required to manage the platform, optional for everyone else (decided).**

| Role | Email | Signs in with |
|---|---|---|
| `owner`, `manager` | **Required and verified.** They receive payout, security and staff emails. | Email + password |
| `kitchen`, `finance` | Optional | Phone + SMS code (`/partner/auth/otp/*`), or email + password if they have one |

Inviting a manager without an email, or promoting a phone-only user to manager, → `422 EMAIL_REQUIRED_FOR_ROLE`. The person adds and verifies an email first (`POST /partner/me/email` → verification link), then the promotion goes through.

**One owner per business (decided).** The owner can't be removed, demoted or suspended (`409 OWNER_REQUIRED`), and can't leave without handing over. Handing over is a two-step transfer so the business is never ownerless and nobody becomes an owner without agreeing:
1. The owner picks an existing member with a verified email: `POST /partner/b/{bid}/ownership-transfer` `{ user_id, my_new_role: "manager" \| "finance" \| null, my_branches?: [rid] }` + reauth.
2. The recipient accepts within 72 hours (`POST /partner/ownership-transfers/{id}/accept`, with their own reauth) or declines. Until then nothing changes, and the owner can cancel.
3. On accept, the roles swap in one transaction; the payout account stays, but a 24-hour payout hold starts (6.8) and both people are emailed.

**Rules the server enforces**
- **Exactly one owner, always** (above).
- **Nobody edits their own role**, and nobody grants a role they couldn't hold themselves → `403 ROLE_NOT_ALLOWED`.
- **Branch scope is checked on every request**: a manager or kitchen member assigned to Lekki gets `404` for anything under Ikeja, and never receives Ikeja's realtime events.
- **Removal is immediate**: deleting or suspending a membership revokes that user's tokens for that business or branch, and a `membership.revoked` event signs the open dashboard out of it (section 9).
- **Step-up for sensitive actions**: changing the payout account, requesting a withdrawal, transferring ownership, closing a branch and removing a manager need a fresh check (`POST /partner/auth/reauth`: password, or an SMS code for phone-only users → `reauth_token`, valid 5 minutes, sent as `X-Reauth-Token`). Missing or stale → `401 REAUTH_REQUIRED`.
- **The owner is emailed** (and finance members, for money events) when the payout account changes, a withdrawal is requested, a manager or finance member is added, a branch is added or closed, or ownership transfer starts. These emails ignore notification settings.

#### Who did what

Every order transition and every settings change records the **actor** (`user_id`, name, role, device). Order responses gain `timeline.actors`:

```jsonc
"timeline": {
  "accepted_at": "…", "ready_at": "…",
  "actors": { "accepted": { "user_id": "usr_…", "name": "Kemi O.", "role": "kitchen" },
              "ready":    { "user_id": "usr_…", "name": "Kemi O.", "role": "kitchen" },
              "rejected": null }
}
```

Auto-accept and system expiry appear as `{ "user_id": null, "name": "Auto-accept" }` / `"System"`. The audit log covers everything else, and is required for payout account changes, role changes, price changes, hours, pauses and rejections.

#### Endpoints

The owner manages everyone from the business level; a manager manages kitchen staff from their branch.

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/partner/b/{bid}/staff` | owner | Everyone in the business: `{ user_id, name, email \| null, phone, role, branches: [{ id, name }], status: active\|suspended, joined_at, last_active_at }`, plus pending invitations. Filter `branch_id`, `role`. |
| POST | `/partner/b/{bid}/staff/invitations` | owner | `{ name, role: "manager" \| "kitchen" \| "finance", branch_ids?: [rid], email?, phone? }`. `branch_ids` is required for `manager` and `kitchen`, and not allowed for `finance` (business-wide). At least one of email or phone; `email` required for managers (`422 EMAIL_REQUIRED_FOR_ROLE`). Sends a single-use link by email, or by SMS when there's only a phone, valid **7 days**. Already a member → `409 ALREADY_MEMBER`; already invited → `409 INVITE_PENDING`. |
| GET | `/partner/r/{rid}/staff` | `staff.manage` | This branch's managers and kitchen staff, plus pending invitations. |
| POST | `/partner/r/{rid}/staff/invitations` | `staff.manage` | A manager inviting **kitchen** staff to this branch: `{ name, role: "kitchen", email?, phone? }`. Any other role → `403 ROLE_NOT_ALLOWED`. |
| POST | `…/staff/invitations/{id}/resend` | as above | New token, old one dies. |
| DELETE | `…/staff/invitations/{id}` | as above | Revoke. |
| GET | `/partner/invitations/{token}` | none | Preview for the accept page: `{ business: { name, logo }, branches: [{ name }], role, invited_by, email \| null, phone_masked, expires_at, account_exists }`. Expired / used → `410 INVITE_EXPIRED`. |
| POST | `/partner/invitations/{token}/accept` | none | New person invited by email: `{ name, password }`. New person invited by phone: `{ name }`, then an SMS code to that phone confirms it (`{ code }` on a second call): no password, they sign in with SMS codes from then on. Either way → creates the user, the membership and a session. Existing partner user: must be signed in **as the invited email or phone**, body empty → adds the membership. Wrong account → `403 INVITE_MISMATCH`. |
| PATCH | `/partner/b/{bid}/staff/{user_id}` | owner | `{ role, branch_ids }` (move a manager between branches, promote kitchen to manager) or `{ status: "suspended" \| "active" }`. |
| PATCH | `/partner/r/{rid}/staff/{user_id}` | `staff.manage` | A manager suspending or reactivating kitchen staff at their branch. |
| DELETE | `/partner/b/{bid}/staff/{user_id}` | owner (+ reauth for a manager) | Remove from the business entirely. Revokes all their sessions for it. |
| DELETE | `/partner/r/{rid}/staff/{user_id}` | `staff.manage` | Remove kitchen staff from this branch. |
| DELETE | `/partner/b/{bid}/staff/me` | any but owner | Leave the business. The owner must transfer ownership first (`409 OWNER_REQUIRED`). |
| POST | `/partner/b/{bid}/ownership-transfer` | `ownership.transfer` + reauth | Starts a transfer (see above). `GET` shows a pending one; `DELETE` cancels it. |
| POST | `/partner/ownership-transfers/{id}/accept` / `decline` | the recipient + reauth | Completes or refuses it. |
| GET | `…/staff/{user_id}/sessions` | owner, or `staff.manage` for their kitchen staff | Devices signed in. |
| DELETE | `…/staff/{user_id}/sessions/{session_id}` | as above | Sign out a lost tablet or a phone that left with an ex-employee. |
| GET | `/partner/b/{bid}/audit-log` | owner | Everything in the business. Filters: `branch_id`, `actor_user_id`, `type`, `from`, `to`, cursor. `{ id, at, actor, branch, type, target, before, after }`. |
| GET | `/partner/r/{rid}/audit-log` | `audit.view` | This branch only. |

Everyone can also manage their own account: `GET/PATCH /partner/me` (name, phone), `POST /partner/me/email` (add or change, with verification), `PUT /partner/me/password` (current + new), `GET/DELETE /partner/me/sessions[/{id}]`.

#### Shared kitchen tablets (optional; open decision)

**The problem.** A busy kitchen usually has **one tablet** at the pass, the counter where finished food is handed over, used by whoever is on shift. If every cook needs their own login, someone signs in at the start of the day and everyone uses that login, so "Accepted by Kemi" really means "accepted by someone on Kemi's login". And if the shared login is the owner's, every cook can see earnings and change the bank account.

**The idea.** Separate *the device* from *the person*:
- The **tablet** gets its own long-lived sign-in that can only do kitchen work, and belongs to the restaurant, not to anyone.
- **People** identify themselves on it with a short personal PIN when they do something, so actions are still attributed to them, without typing a full password with floury hands.

**How it works day to day**
1. **Setting up the tablet (once).** An owner or manager opens *Staff → Devices → Add kitchen tablet* on their own phone or laptop: `POST /partner/r/{rid}/devices` returns a 6-digit pairing code valid 10 minutes. On the tablet, they open the partner site, choose *Set up as kitchen tablet*, and enter the code (`POST /partner/devices/pair`). The tablet now has a **device session**:
   - restricted to `orders.view`, `orders.act`, `kitchen.status` and `menu.availability`: never earnings, menu prices, settings or staff;
   - it doesn't end when the browser closes, so it survives a restart overnight;
   - it receives new-order push alerts and plays the order sound.
2. **Each cook's PIN (once each).** From their own account, every kitchen member sets a 4–6 digit PIN for that restaurant: `PUT /partner/r/{rid}/me/pin`. The PIN only works on that restaurant's paired tablets; it is not a password and signs in to nothing else.
3. **During a shift.** The tablet shows live orders to anyone looking at it, since reading is harmless. When someone taps *Accept*, *Reject*, *Mark ready*, *Handed to courier*, *Pause* or a sold-out switch, the tablet asks "Who's this?": a row of staff names; they tap theirs and enter their PIN (`POST /partner/devices/active-user` `{ user_id, pin }`). They stay "active" on the tablet until 2 minutes pass without a tap, or someone else taps their own name, so a cook working through five orders enters the PIN once.
4. **Safety.**
   - Five wrong PINs lock that person on that tablet for 15 minutes (`423 PIN_LOCKED`).
   - Removing someone from the restaurant kills their PIN at once.
   - A lost or stolen tablet is revoked from *Staff → Devices* (`DELETE /partner/r/{rid}/devices/{id}`), which signs it out immediately.
   - Pairing, revoking and every PIN lockout go in the audit log.

**Compared with individual logins only**

| | Individual logins only | Paired tablet + PINs |
|---|---|---|
| Kitchens that share one tablet | Share a login in practice; actions not really attributable | Supported properly |
| Who did it | Accurate only if people don't share | Accurate |
| Risk if the tablet walks off | Whoever's login it was, possibly an owner's | Kitchen actions only; revoke in one tap |
| Build cost | None beyond staff accounts | Device pairing, PIN storage (hashed), the "Who's this?" picker |

Individual logins are enough for launch. Tablets matter once restaurants with several cooks are onboarded. The endpoints above are the full set, so it can be added later without changing anything else.

#### What the frontend needs from this

- `/partner/me` returns, per branch, the `role` **and the resolved `permissions` array**. The dashboard hides what a role can't use (Earnings for `kitchen`, Settings for `kitchen`/`finance`, the balance and payout account for managers, other branches for everyone but the owner and finance) but the server is the one that refuses.
- A **branch switcher** listing only the branches the person covers, plus an **All branches** view for the owner and finance (business dashboard, balance, payouts, staff across branches). Every branch request carries that branch's `rid`; business requests carry `bid`.
- New screens: **Staff** (list, invite by email or phone, roles, sessions), **invitation accept** page (`/partner/invite/{token}`, with the SMS-code step for phone invites), **Activity** (audit log), and a **Sign in with phone number** option on partner sign-in.

---

## 7. Grub Box staff (internal admin)

The people who run the platform: they check restaurant documents, help customers, fix stuck orders, issue refunds, pay restaurants and run promotions. Several features above already depend on them: checks after instant verification, suspensions, "Report a problem", refunds and payout holds.

They are a **third account type**, kept apart from customers and partners:

- **A separate app**: an admin console on its own host (e.g. `admin.grubbox.ng`), not part of this repo or the customer and partner sites.
- **A separate API surface**: everything under `/admin/…`, with its own token audience. A customer or partner token can never call `/admin`, and an admin token can't call the customer or partner APIs.
- **A separate identity**: a staff member who also orders food has a normal customer account as well; the two are never linked.

### 7.1 Accounts and sign-in

- **No sign-up.** Accounts are created by an `admin`, for a company email address only.
- **Sign in through the company's Google Workspace (or Microsoft) single sign-on**, with two-step verification required by an authenticator app or security key. No SMS codes for staff: SIM-swap fraud is common, and these accounts can move money. Without SSO: email + password + authenticator code, all three required.
- **Short sessions**: 8 hours at most, 30 minutes idle. Sensitive actions need a fresh two-step check (`POST /admin/auth/reauth` → `X-Reauth-Token`, 5 minutes), the same pattern as partners.
- **Network limits** (recommended) for `finance_ops` and `admin`: only from the office network or company VPN.
- **Leaving the company**: deactivating the account in SSO, or at `POST /admin/staff/{id}/deactivate`, ends every session immediately.
- **Personal accounts only**: no shared logins, so every action has a name on it.

### 7.2 Roles

A person can hold more than one role (common in a small team); their permissions are the union.

| Role | Who | Does |
|---|---|---|
| `support_agent` | Customer and partner support | Looks up customers and orders, answers live chat and "Report a problem", cancels stuck orders, refunds up to a limit |
| `support_lead` | Runs the support team | Everything an agent does, a higher refund limit, approves agents' over-limit refunds, assigns conversations |
| `verification_reviewer` | Onboarding checks | Reviews business and branch documents; approves, rejects, suspends |
| `partnerships` | Restaurant relationships | Onboards and helps restaurants, edits listings, sets each restaurant's commission rate, "view as" a restaurant |
| `finance_ops` | Money operations | Payouts, failed transfers, holds, reconciliation with the payment provider, large refunds, ledger corrections |
| `dispatch_ops` | Live delivery operations | Watches unassigned and late orders, reassigns couriers, manages couriers |
| `marketing` | Growth | Coupons, offers, Grub Pass, featured restaurants, help articles, cuisines |
| `analyst` | Reporting | Read-only reports with no personal data |
| `admin` | A few senior people (at least two) | Staff accounts, roles and platform settings. Not a "can do everything" role: an admin who also handles money needs `finance_ops` as well |

### 7.3 Permissions

| Permission | What it unlocks | agent | lead | reviewer | partnerships | finance | dispatch | marketing | analyst | admin |
|---|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `customers.view` | Search and open customers (personal data masked) | ✓ | ✓ | | | ✓ | ✓ | | | |
| `customers.reveal` | Unmask phone, email or address on one record, with a reason | ✓ | ✓ | | | ✓ | ✓ | | | |
| `customers.manage` | Block, unblock, sign out, close an account on request | | ✓ | | | | | | | |
| `orders.view` | Any order, with full timeline, payments and courier track | ✓ | ✓ | | ✓ | ✓ | ✓ | | | |
| `orders.intervene` | Cancel, move a stuck order on, mark delivered/collected | ✓ | ✓ | | | | ✓ | | | |
| `refunds.issue` | Refund up to the role's limit (below) | ✓ | ✓ | | | ✓ | | | | |
| `refunds.approve` | Approve someone else's refund over their limit | | ✓ | | | ✓ | | | | |
| `support.chat` | Answer customer and partner conversations | ✓ | ✓ | | ✓ | | | | | |
| `support.assign` | Assign and reassign conversations | | ✓ | | | | | | | |
| `restaurants.view` | Businesses, branches, staff lists, verification state | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | | | |
| `restaurants.verify` | Approve or reject documents | | | ✓ | | | | | | |
| `restaurants.suspend` | Suspend or unsuspend a branch or business | | | ✓ | | | | | | |
| `restaurants.manage` | Edit listings, set commission rate, cap delivery radius | | | | ✓ | | | | | |
| `restaurants.view_as` | Read-only "view as" a branch dashboard | | ✓ | | ✓ | | | | | |
| `payouts.view` | Balances, payouts, withdrawals for any business | | | | | ✓ | | | | |
| `payouts.manage` | Retry failed payouts, place or release holds | | | | | ✓ | | | | |
| `ledger.adjust` | Manual credit or debit to a business or customer wallet (needs a second approver) | | | | | ✓ | | | | |
| `promotions.manage` | Coupons, offers, Grub Pass, featured restaurants | | | | | | | ✓ | | |
| `content.manage` | Help articles, cuisines, delivery areas | | | | | | | ✓ | | ✓ |
| `dispatch.manage` | Dispatch board, reassign couriers, manage couriers | | | | | | ✓ | | | |
| `reports.view` | Aggregated reports, no personal data | | ✓ | | ✓ | ✓ | ✓ | ✓ | ✓ | |
| `config.manage` | Fees, delivery pricing, commission default, `verification_mode`, refund limits (needs a second approver) | | | | | | | | | ✓ |
| `staff_accounts.manage` | Create, deactivate staff; change roles (needs a second admin) | | | | | | | | | ✓ |
| `audit.view` | The admin audit log | | ✓ | | | ✓ | | | | ✓ |

**Refund limits** (config values; starting points):

| Role | Per order | Per day | Above that |
|---|---|---|---|
| `support_agent` | ₦10,000 | ₦50,000 | Goes to a `support_lead` or `finance_ops` for approval |
| `support_lead` | ₦50,000 | ₦250,000 | Goes to `finance_ops` |
| `finance_ops` | Any | Any | Over ₦200,000 needs a second `finance_ops` |

A refund can never exceed what was paid minus earlier refunds, goes back to the original payment method or the wallet (customer's choice when both are possible), and is charged to the restaurant only when the cause was theirs (`charge_to: restaurant | grub_box | courier`).

### 7.4 Safeguards

- **Deny by default**: no permission, no access. Every `/admin` request is checked, and anything not in 7.3 doesn't exist for staff.
- **Two-person approval** for: ledger adjustments, refunds over the requester's limit, config changes (fees, delivery pricing, commission, `verification_mode`, refund limits), staff role changes, bulk actions (mass refunds, mass coupon issue), and lifting a suspension that was for fraud. One person requests, a **different** person with the permission approves; requests expire after 24 hours. Nobody approves their own.
- **Personal data masked by default**: `+234 80• ••• 1234`, `a•••@gmail.com`, area only for addresses. Revealing a field is per record, needs a reason, is logged, and is rate-limited per person.
- **"View as" a branch is read-only and visible to the restaurant**: 30 minutes, a reason or ticket number required, no actions possible. The restaurant's Activity log shows "Grub Box support viewed your dashboard at 14:05: [reason]". Customers are never impersonated; support looks at their account and orders inside the admin console instead.
- **Grub Box never acts as the restaurant or the customer**: when support cancels or refunds, the actor recorded is the staff member, and the restaurant and customer see "Grub Box support", not the person's name.
- **Staff can't change the payout account** of a business, or move a restaurant's money anywhere except back to customers as refunds. A restaurant locked out of its account recovers it through the owner's identity check, not through staff editing bank details.
- **The audit log can't be edited by anyone**, including admins. Every write, every reveal of personal data and every "view as" goes in, and is copied to separate storage.
- **Admins can't raise their own access**: role changes need a second admin, which is why there are always at least two.

### 7.5 Endpoints

| Area | Endpoints |
|---|---|
| Staff and audit | `GET/POST /admin/staff`, `PATCH /admin/staff/{id}` (roles → approval), `POST /admin/staff/{id}/deactivate`, `GET /admin/audit-log?actor=&type=&target=&from=&to=`, `GET /admin/approvals?status=`, `POST /admin/approvals/{id}/approve` / `reject` |
| Customers | `GET /admin/customers?q=` (name, phone, email, order code), `GET /admin/customers/{id}` (masked), `POST /admin/customers/{id}/reveal` `{ fields, reason }`, `POST /admin/customers/{id}/block` / `unblock` / `sign-out` |
| Orders | `GET /admin/orders?q=&status=&branch_id=&from=&to=&late=true`, `GET /admin/orders/{id}` (timeline, events, payments, refunds, courier track), `POST /admin/orders/{id}/cancel` `{ reason, refund }`, `POST /admin/orders/{id}/refunds` `{ amount, line_ids?, reason, to: original\|wallet, charge_to }`, `POST /admin/orders/{id}/status` `{ to, reason }` (move a stuck order on) |
| Support | `GET /admin/support/conversations?status=&assignee=&type=customer\|partner`, `POST /admin/support/conversations/{id}/assign` / `messages` / `close`. Partner "Report a problem" issues arrive here linked to their order. |
| Verification | `GET /admin/verifications?status=&mode=&level=business\|branch`, `GET /admin/verifications/{id}` (documents via short-lived private links), `POST /admin/verifications/{id}/approve`, `POST /admin/verifications/{id}/reject` `{ documents: { cac: "Unreadable photo" } }` |
| Restaurants | `GET /admin/businesses?q=`, `GET /admin/businesses/{bid}` (branches, staff, verification, balance summary), `POST /admin/businesses/{bid}/suspend` / `unsuspend`, `POST /admin/restaurants/{rid}/suspend` / `unsuspend` `{ reason }`, `PATCH /admin/restaurants/{rid}` (listing fixes, `commission_rate`, `delivery_radius_cap_km`), `POST /admin/restaurants/{rid}/view-as` `{ reason }` → read-only partner session |
| Money | `GET /admin/payouts?status=failed\|held`, `POST /admin/payouts/{id}/retry`, `POST /admin/businesses/{bid}/payouts/hold` / `release` `{ reason }`, `POST /admin/ledger/adjustments` `{ business_id \| customer_id, branch_id?, amount, reason }` → approval, `GET /admin/reconciliation?date=` (payment provider vs ledger, with mismatches) |
| Promotions and content | CRUD on `/admin/coupons`, `/admin/offers`, `/admin/grub-pass`, `/admin/featured`, `/admin/help/articles`, `/admin/cuisines`, `/admin/delivery-areas` |
| Dispatch | `GET /admin/dispatch/board` (orders ready or late without a courier), `POST /admin/orders/{id}/reassign-courier`, `/admin/couriers…` (defined with the rider app) |
| Settings | `GET /admin/config`, `PUT /admin/config/{key}` → approval. Keys: `service_fee`, `delivery_pricing.{city}`, `commission_rate_default`, `verification_mode`, `accept_window_seconds`, `refund_limits`, `withdrawal_minimum` |

---

## 8. Courier and dispatch

The rider app is a separate product, but the web app depends on what dispatch produces. The minimum the order needs:

- **Assignment**: when an order is `accepted`, dispatch assigns a courier → `courier.state: "enroute"`, name, proxy phone, `eta_seconds`.
- **Arrival** at the restaurant → `courier.state: "arrived"` (unlocks Handed to courier).
- **Location** while `picked_up`, at least every 10 s, for customer tracking.
- **Delivery** → `delivered`, with time.
- **Courier states**: `unassigned | enroute | arrived | delivered | none` (`CourierState`). `none` = pickup order or cancelled.

If assignment takes longer than N minutes after `ready`, the restaurant sees "Still finding a courier" and support is alerted. Today an order can sit on "Courier: not assigned yet" forever.

---

## 9. Realtime events

The partner dashboard has to react in seconds (a 180 s accept window), and the customer tracking page has to move without refreshing. Use **WebSockets** (or SSE for read-only streams) with these channels; every event carries the full updated resource plus `version`, so the client never has to merge partial state.

| Channel | Events | Consumer |
|---|---|---|
| `partner.restaurant.{rid}` | `order.created`, `order.updated`, `order.cancelled`, `courier.updated`, `kitchen.updated` (incl. timed reopen and auto-accept hold), `menu.availability_changed`, `verification.updated`, `staff.updated` | Partner dashboard. Events are filtered by the subscriber's permissions: a `kitchen` member never receives money figures. |
| `partner.business.{bid}` | `branch.summary_updated` (orders and sales per branch), `payout.updated`, `withdrawal.updated`, `branch.added`, `branch.closed`, `ownership_transfer.updated` | Owner and finance only: the All branches view |
| `partner.user.{user_id}` | `membership.updated` (role or branches changed: reload permissions), `membership.revoked` (removed or suspended: leave that business or branch now), `session.revoked` | Every signed-in partner device |
| `customer.order.{order_id}` | `order.updated`, `courier.location` | Tracking page |
| `customer.user.{user_id}` | `notification.created` | Header bell |
| `restaurant.public.{slug}` | `accepting.changed`, `menu.availability_changed` | Restaurant page / open carts |
| `support.conversation.{id}` | `message.created` | Live chat (customer, partner and the assigned support agent) |
| `admin.queue.support` | `conversation.created`, `conversation.assigned`, `issue.reported` | Support agents and leads |
| `admin.queue.verification` | `verification.submitted`, `document.replaced` | Verification reviewers |
| `admin.dispatch` | `order.needs_courier`, `order.late`, `courier.updated` | Dispatch ops |
| `admin.approvals` | `approval.requested`, `approval.decided` | Anyone who can approve the request's kind |

**New-order alerting.** `order.created` must also go out as a **web push notification** to every signed-in partner device whose member has `orders.act` (and to paired kitchen tablets), so it reaches a tablet whose tab is in the background (the dashboard can't play sound or flash the tab title for an order it never hears about). On reconnect, clients call the `GET` endpoints to resync, so events never need to be replayed.

---

## 10. Files, payments and outbound messages

**Uploads** (KYC documents, dish photos, logo, cover, avatars): `POST /uploads` → `{ upload_url, file_id }` (presigned, 10-minute expiry), then reference `file_id`. Check content type and size server-side; strip EXIF from photos; serve public images through a CDN with resizing. **KYC documents are private**: never on a public URL, only to reviewers.

**Payments.** Use a Nigerian provider (Paystack or Flutterwave) for cards, bank transfer and USSD:
1. `POST /orders` returns `{ payment: { provider, reference, authorization_url | access_code } }`.
2. The provider's checkout runs in the browser.
3. **Only the provider webhook** (`POST /webhooks/{provider}`, signature-verified, idempotent on `reference`) moves the order out of `pending_payment`. Never trust the browser's "payment succeeded".
4. Refunds (rejection, auto-reject, cancellation) are issued by the server and tracked on the order (`refund: pending | done`).
5. Wallet payments debit the wallet in the same database transaction as order creation.

Payouts to restaurants use the provider's transfer API to the verified account, recorded in `payouts`.

**Outbound messages.** Email (receipts, password reset, payout sent, payout account changed), SMS (order updates if `sms_updates`), push. All respect `AccountSettings`, and transactional messages (password reset, payout account changed) always send.

---

## 11. Frontend integration map

What each mock in this repo becomes. Replace them one area at a time behind the same hooks, so components don't change. The frontend's API client converts snake_case responses to its camelCase types (and back for request bodies) in one place, so no component ever sees a snake_case name.

| Frontend today | Where | Replace with |
|---|---|---|
| `restaurantRepository` (mock list, search) | `src/lib/data/index.ts`, `restaurants.ts` | `GET /restaurants`, `/restaurants/{slug}`, `/search` |
| `COUPONS`, `SERVICE_FEE`, `TIP_OPTIONS`, `CHECKOUT_ADDONS`, `calculateTotals` | `src/lib/data/index.ts`, `src/lib/pricing.ts` | `POST /checkout/quote`, `GET /checkout/addons` |
| `useRestaurantSettings` / `useMinimumOrder` | `src/lib/restaurant-settings.tsx` | Customer: restaurant detail `minimum_order`. Partner: `PATCH /partner/r/{rid}` |
| Customer session + accounts (`grubbox.session.v1`, `grubbox.accounts.v1`) | `src/lib/auth.tsx` | `/auth/*`, `/me` |
| Orders store + clock-based progress | `src/lib/orders.ts` | `/orders`, `/orders/{id}/tracking`, `customer.order.*` |
| Cart (`grubbox.cart.v1`) | `src/lib/cart.tsx` | Stays client-side; priced by `/checkout/quote` |
| Addresses, payment methods, wallet, settings | `src/lib/account.tsx` | `/me/addresses`, `/me/payment-methods`, `/me/wallet`, `/me/settings` |
| Delivery areas, `nearestArea`, the saved location and its history (`grubbox.location.v1`, `…location.history.v1`) | `src/lib/location.tsx` | `/delivery-areas`, `/geo/resolve`, `/me/location`, `/me/location/history` |
| Restaurant address (Settings field that doesn't save) | `SettingsView.tsx` | `/partner/r/{rid}/location` with a map-pin confirm |
| Favourites | `src/lib/favourites.tsx` | `/me/favourites` |
| Reviews | `src/lib/reviews.tsx` | `/orders/{id}/review`, `/restaurants/{slug}/reviews` |
| Notifications (generated in the browser) | `src/lib/notifications.tsx` | `/me/notifications` + `customer.user.*` |
| Offers, Grub Pass, loyalty | `src/lib/data/promotions.ts`, `profile.ts` | `/offers`, `/grub-pass`, `/me/loyalty` |
| Help articles, chat | `src/lib/data/help.ts`, `ChatView` | `/help/articles`, `/support/*` |
| Partner session, accounts, sign-up | `src/lib/partner.tsx` (`PartnerAuthProvider`) | `/partner/auth/*`, `/partner/me`. The Bukka Hut demo stays on mock data. |
| Partner menu (`grubbox.partner.menu.v1`, `…menus.v1`) | `usePartnerMenu` | `/partner/r/{rid}/menu*` |
| Kitchen status, timed pause | `useKitchenStatus` | `/partner/r/{rid}/kitchen*` |
| Auto-accept + rules, **run in the browser** | `PartnerDashboard.tsx` interval, `useAutoAcceptRules` | Server job + `PUT …/kitchen/auto-accept` |
| Live order feed (in memory, resets on reload) | `INITIAL_PARTNER_ORDERS`, `PartnerDashboard.tsx` | `GET …/orders/live` + `partner.restaurant.*` |
| KYC (`grubbox.partner.kyc.v1`) | `usePartnerKyc`, `OnboardingDialog` | `/partner/r/{rid}/verification*`, `/banks*`, `/uploads` |
| Week data, KPIs, payout, budget constants | `src/lib/data/partner.ts` (`WEEK_*`, `PARTNER_PROFILE`, `KITCHEN_BUDGET`, `PAYOUTS`) | `GET …/dashboard`, `…/earnings/*`, `…/payouts`, `…/budgets/*` |
| One owner per restaurant; every screen shown to everyone | `PartnerSidebar.tsx` (`PARTNER_VIEWS`), all partner views | `permissions` from `/partner/me` to hide views and controls; **new screens**: Staff, invitation accept (`/partner/invite/[token]`), Activity (audit log), restaurant switcher; `partner.user.*` events |

---

## 12. Build order

Each phase leaves the product working end to end; nothing waits on the last phase.

1. **Foundations**: the Next.js backend-for-frontend session layer, auth for all three account types (customer; partner email + password and phone + SMS code; Grub Box staff through company sign-on with two-step), `/me`, `/partner/me`, uploads, error and pagination conventions, the event log and the admin audit log. **Businesses, branches, memberships and permission checks from day one**, even while every business has one branch and only its owner: retrofitting authorisation onto finished endpoints is where access bugs come from. Admin staff accounts, roles and two-person approvals also start here.
2. **Restaurants can exist**: partner sign-up (business + first branch + owner), **branch location with map-pin confirm**, verification split into business (CAC, owner ID, payout account) and branch (permit, location) in **instant** mode, with the reviewed states built alongside, and the **admin verification queue**. Branch profile, **hours**, **menu CRUD with options and photos**, availability. Public catalogue reads from it.
3. **Orders without money**: customer saved location, quote with **distance-based delivery fees**, order creation, the full lifecycle, partner order actions (with actors), kitchen status, Busy (15 min default) and timed pause, **server-side auto-accept**, accept-window expiry, realtime channels, web push for new orders. **Staff invitations (email or SMS), branch managers, kitchen staff, adding branches and removal** land here, because kitchens need cooks on the orders as soon as orders flow. **Admin order lookup, intervention and support chat** too, because stuck orders need a human from the first real order. Use a fake payment provider.
4. **Money in**: payment provider, webhooks, refunds (with the admin refund limits and approvals), saved cards via tokenisation, wallet and top-ups, coupons.
5. **Money out**: per-business commission ledger tagged by branch, settling → available balance, branch and all-branches dashboards, branch and business earnings, statements, **withdrawals and monthly automatic payouts**, payout holds, ownership transfer, and the admin payout, ledger-adjustment and reconciliation tools.
6. **Courier dispatch** integration: assignment, arrival, location, proxy numbers, the admin dispatch board.
7. **Everything else**: reviews and replies, notifications and settings, help articles, loyalty and Grub Pass, budget, audit log screens, promotions and content tools in admin, shared kitchen tablets with PINs (if chosen), switching verification to `reviewed`.

---

## 13. Decisions

### Decided

| # | Question | Decision | Where |
|---|---|---|---|
| 1 | Verification: instant or reviewed? | **Instant at launch; reviewed is the final form.** Both paths built now; a config switch moves between them. | 6.1 |
| 2 | Payouts: automatic or on demand? | **Both**, from one ledger: withdraw any time, automatic payout of the rest on the 1st. | 4, 6.8 |
| 4 | Delivery fee model | **Distance-based**, from the branch's confirmed location. | 4, 5.1, 6.2 |
| 5 | Demo kitchen | **Stays in the frontend**; no backend work. | 2 |
| 6 | Partial acceptance | **No.** Accept the whole order or reject it. | 3 |
| 7 | Busy mode | **15 minutes by default**; each branch can set its own (5–60). | 4, 6.4 |
| 8 | Multiple branches | **A business with branches.** One owner sees and runs every branch and the money across them; **managers are assigned to branches and see only theirs**. Business documents and the payout account are set up once; permits and locations per branch. | 6, 6.1, 6.8, 6.11 |
| 9 | Session transport | **Next.js backend-for-frontend**: tokens never reach the browser. | 2 |
| 10 | Staff without email | **Email optional for kitchen and finance staff** (phone + SMS code); **required for owners and managers**. | 6.11 |
| 12 | How many owners | **Exactly one owner per business**, with a two-step ownership transfer. (Replaces the earlier "several owners".) | 6.11 |
| 14 | Grub Box staff accounts | **A third account type** with its own app and `/admin` API, company sign-on with required two-step verification, nine roles, refund limits and two-person approval for money and settings. | 7 |

### Still open

3. **Commission base.** 15% of the food subtotal before or after discounts? Who funds coupon discounts (Grub Box or the restaurant), and does it differ per coupon? Store `commission_base` and `discount_funded_by` on every order from the start, so either answer works without a migration.
11. **Kitchen tablets.** Individual logins only at launch, or also paired tablets with per-person PINs? Fully explained in 6.11; nothing else depends on it.
13. **Two-step sign-in for restaurant owners.** Grub Box staff must use it (7.1). Should owners and managers too, given they control the payout account, branches and staff?
15. **Refund limits and withdrawal minimum.** The figures in 7.3 and 6.8 (₦10,000 / ₦50,000 / ₦200,000 refund tiers; ₦5,000 minimum withdrawal) are starting points. Confirm them before launch; they're config, so they can change without a release.
