"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { CheckoutSkeleton } from "@/components/checkout/CheckoutSkeleton";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { AlertIcon, CheckIcon, PinIcon, RefreshIcon } from "@/components/icons";
import {
  CHECKOUT_ADDONS,
  COUPONS,
  DROPOFF_PRESETS,
  TIP_OPTIONS,
} from "@/lib/data";
import { DishPhoto } from "@/components/restaurant/DishPhoto";
import { SavedAddressDialog } from "@/components/account/SavedAddressDialog";
import { PaymentMethodDialog } from "@/components/account/PaymentMethodDialog";
import { useAddresses, usePayments, useWallet } from "@/lib/account";
import { useCart } from "@/lib/cart";
import { useLocation } from "@/lib/location";
import { accountIdOf, useAuth } from "@/lib/auth";
import { useMinimumOrder } from "@/lib/restaurant-settings";
import { createOrder, type DeliveryAddress } from "@/lib/orders";
import { calculateTotals, discountFor } from "@/lib/pricing";
import { DELIVERY_FEE_FROM, formatNaira } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { Fulfillment, Restaurant } from "@/lib/types";

const STEPS = ["Your Order", "Delivery", "Payment"] as const;

interface CheckoutFlowProps {
  restaurants: Restaurant[];
}

export function CheckoutFlow({ restaurants }: CheckoutFlowProps) {
  const router = useRouter();
  const { cart, lines, subtotal, setQuantity, add, quantityOf, clear, hydrated } =
    useCart();
  const {
    location: detected,
    status: locationStatus,
    error: locationError,
    detect: detectLocation,
  } = useLocation();
  const locating = locationStatus === "locating";
  const { session, openAuth } = useAuth();

  const [step, setStep] = useState(0);
  const [fulfillment, setFulfillment] = useState<Fulfillment>("delivery");
  const [couponIndex, setCouponIndex] = useState(0);
  // Null means "whatever is the sensible default right now" — see below.
  const [addressChoice, setAddressChoice] = useState<string | null>(null);
  const [paymentChoice, setPaymentChoice] = useState<string | null>(null);
  const [addressDialogOpen, setAddressDialogOpen] = useState(false);
  const [cardDialogOpen, setCardDialogOpen] = useState(false);
  const { addresses, defaultAddress } = useAddresses();
  const { payments: cards } = usePayments();
  const { balance: walletBalance, spend: spendWallet } = useWallet();
  const [dropoffIndex, setDropoffIndex] = useState<number | null>(null);
  const [instructions, setInstructions] = useState("");
  const [tipPercent, setTipPercent] = useState(10);
  const [placing, setPlacing] = useState(false);

  const restaurant = useMemo(
    () => restaurants.find((r) => r.slug === cart.restaurantSlug) ?? null,
    [restaurants, cart.restaurantSlug],
  );

  // Set by the kitchen. Measured on food alone — before fees, tip and
  // discounts — so a coupon can't push an order back under it.
  const minimumOrder = useMinimumOrder(
    restaurant ?? { slug: "", minimumOrder: 0 },
  );
  const shortBy = Math.max(0, minimumOrder - subtotal);
  const belowMinimum = shortBy > 0;

  const coupon = COUPONS[couponIndex];
  const totals = calculateTotals({
    subtotal,
    coupon,
    fulfillment,
    // Until checkout asks the API for a quote, an unknown distance-based
    // fee is shown at its lowest rather than as free.
    deliveryFee: restaurant?.deliveryFee ?? DELIVERY_FEE_FROM,
    tipPercent,
  });

  // Before hydration the cart is empty by definition, so hold the layout
  // rather than flashing the empty state at everyone.
  if (!hydrated) {
    return (
      <div className="shell max-w-app pb-page-bottom">
        <CheckoutSkeleton />
      </div>
    );
  }

  if (lines.length === 0 || !restaurant) {
    return (
      <main className="mx-auto flex w-full max-w-focus flex-1 flex-col justify-center px-6 py-section">
        <EmptyState
          variant="cart"
          illustration="orderFood"
          title="Your cart is empty"
          description="Add dishes from a restaurant to get started."
          action={
            <ButtonLink href="/browse" size="lg">
              Browse food
            </ButtonLink>
          }
        />
      </main>
    );
  }

  // Where it can go: the location picked in the header, then the account’s
  // saved addresses. Nothing is assumed — a new account with no location set
  // is asked for one rather than handed a demo address.
  const addressOptions: (DeliveryAddress & { id: string })[] = [
    ...(detected
      ? [
          {
            id: "location",
            label:
              detected.source === "detected"
                ? `Current location · ${detected.area}`
                : detected.area,
            line: detected.line ?? `${detected.area}, ${detected.city}`,
          },
        ]
      : []),
    ...addresses.map((address) => ({
      id: address.id,
      label: address.label,
      line: address.detail,
    })),
  ];
  // The header location is the most recent choice, so it leads; otherwise
  // the account’s default address.
  const chosenAddress =
    addressOptions.find((option) => option.id === addressChoice) ??
    addressOptions.find((option) => option.id === "location") ??
    addressOptions.find((option) => option.id === defaultAddress?.id) ??
    addressOptions[0] ??
    null;
  // What the delivery step shows is what the order records, so the order,
  // its tracking page and the rider all read the same address.
  const deliveryAddress: DeliveryAddress | null = chosenAddress
    ? { label: chosenAddress.label, line: chosenAddress.line }
    : null;
  const needsAddress = fulfillment === "delivery" && !deliveryAddress;

  // The account’s own cards, cash, and the wallet only when it covers the bill.
  const walletShort = Math.max(0, totals.total - walletBalance);
  const paymentOptions = [
    ...cards.map((card) => ({
      id: card.id,
      icon: "💳",
      label: card.label,
      note: null as string | null,
      disabled: false,
    })),
    {
      id: "cash",
      icon: "💵",
      label: fulfillment === "delivery" ? "Cash on delivery" : "Cash at pickup",
      note: null,
      disabled: false,
    },
    {
      id: "wallet",
      icon: "👛",
      label: `Grub Box Wallet · ${formatNaira(walletBalance)}`,
      note:
        walletShort === 0
          ? null
          : walletBalance === 0
            ? "Top up from your profile to pay with it"
            : `${formatNaira(walletShort)} short for this order`,
      disabled: walletShort > 0,
    },
  ];
  // Cash is never disabled, so there’s always something to fall back to.
  const payment =
    paymentOptions.find((o) => o.id === paymentChoice && !o.disabled) ??
    paymentOptions.find((o) => !o.disabled)!;

  // Saved addresses belong to an account, so a guest signs in first.
  function addAddress() {
    if (session) setAddressDialogOpen(true);
    else openAuth("login");
  }

  function placeOrder() {
    if (!restaurant || belowMinimum || needsAddress) return;
    // Orders belong to an account. A guest is asked to sign in here rather
    // than when they open checkout, so building the cart costs them nothing.
    if (!session) {
      openAuth("login");
      return;
    }
    if (payment.id === "wallet" && !spendWallet(totals.total)) return;
    setPlacing(true);

    const order = createOrder({
      customerEmail: session.email,
      customerId: accountIdOf(session) as string,
      restaurantSlug: restaurant.slug,
      restaurantName: restaurant.name,
      restaurantAddress: restaurant.address,
      lines,
      totals,
      fulfillment,
      paymentMethodId: payment.id,
      paymentLabel: `${payment.icon} ${payment.id === "wallet" ? "Grub Box Wallet" : payment.label}`,
      couponCode: coupon.code,
      instructions,
      etaMinutes: fulfillment === "delivery" ? 25 : 10,
      deliveryAddress: fulfillment === "delivery" ? deliveryAddress : null,
    });

    clear();
    router.push(`/orders/${order.id}/confirmation`);
  }

  const isDelivery = fulfillment === "delivery";

  return (
    <>
      {/* Fulfillment ------------------------------------------------------- */}
      <div className="shell max-w-app flex justify-center">
        <div
          role="radiogroup"
          aria-label="Fulfillment method"
          className="border-hairline bg-surface inline-flex rounded-full border-2 p-1.25"
        >
          {(
            [
              { value: "delivery", label: "🛵 Delivery", eta: "25 min" },
              { value: "pickup", label: "🏃 Pickup", eta: "10 min" },
            ] as const
          ).map((option) => {
            const selected = fulfillment === option.value;
            return (
              <button
                key={option.value}
                role="radio"
                aria-checked={selected}
                onClick={() => setFulfillment(option.value)}
                className={cn(
                  "flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-extrabold whitespace-nowrap",
                  "transition-colors duration-200 ease-[var(--ease-out-strong)]",
                  selected ? "bg-primary text-canvas" : "text-fg-muted hover:text-fg",
                )}
              >
                <span>{option.label}</span>
                <span className="font-semibold opacity-85">· {option.eta}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Progress ---------------------------------------------------------- */}
      <ol className="shell max-w-app flex items-center gap-2 pt-5">
        {STEPS.map((label, index) => {
          const done = index < step;
          const current = index === step;
          return (
            <li key={label} className="flex flex-1 items-center gap-2">
              <button
                type="button"
                onClick={() => index <= step && setStep(index)}
                disabled={index > step}
                aria-current={current ? "step" : undefined}
                className="flex items-center gap-2.5 px-1 py-2 disabled:cursor-default"
              >
                <span
                  className={cn(
                    "flex size-7 flex-none items-center justify-center rounded-full text-[13px] font-extrabold",
                    done && "bg-success text-white",
                    current && "bg-primary text-canvas",
                    !done && !current && "bg-hairline text-fg-subtle",
                  )}
                >
                  {done ? <CheckIcon size={13} /> : index + 1}
                </span>
                <span
                  className={cn(
                    "hidden text-[14.5px] font-extrabold sm:inline",
                    current ? "text-fg" : "text-fg-subtle",
                  )}
                >
                  {label}
                </span>
              </button>
              {index < STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-0.5 max-w-15 flex-1 transition-colors duration-300",
                    done ? "bg-success" : "bg-hairline",
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>

      <div className="shell max-w-app flex flex-1 flex-col items-start gap-12 pt-6 pb-page-bottom lg:flex-row">
        {/* `w-full` matters below `lg`: the parent is a column with
            `items-start`, so without it this column sizes to its content and
            the add-on rail's full scroll width (~900px) becomes the column's,
            pushing Place Order off a phone screen. */}
        <div className="w-full min-w-0 flex-1">
          {belowMinimum && (
            <div
              id="minimum-order-note"
              role="status"
              className="mb-6 flex items-start gap-3 rounded-2xl border-2 border-[rgba(247,200,115,0.3)] bg-[rgba(247,200,115,0.12)] px-4.5 py-3.5"
            >
              <AlertIcon className="text-accent mt-0.5 flex-none" />
              <div className="min-w-0 flex-1">
                <p className="text-fg text-[13.5px] font-extrabold">
                  Add {formatNaira(shortBy)} more to place this order
                </p>
                <p className="text-fg-subtle text-[12.5px]">
                  {restaurant.name} has a {formatNaira(minimumOrder)} minimum,
                  counted on food before fees and discounts.
                </p>
              </div>
              <ButtonLink
                href={`/restaurants/${restaurant.slug}`}
                size="sm"
                variant="outline"
                className="flex-none"
              >
                Add items
              </ButtonLink>
            </div>
          )}

          {/* Step 1 — the order --------------------------------------------- */}
          {step === 0 && (
            <section>
              <h1 className="font-display mb-1.5 text-3xl">Your order</h1>
              <p className="text-fg-subtle mb-6 text-sm">
                From {restaurant.name} · {restaurant.address}
              </p>

              <ul className="mb-5 flex flex-col gap-4">
                {lines.map((line) => (
                  <li
                    key={line.itemId}
                    className="border-hairline bg-surface flex items-center gap-4 rounded-[20px] border-2 p-4"
                  >
                    <div className="relative size-18 flex-none overflow-hidden rounded-2xl">
                      <DishPhoto src={line.image} sizes="72px" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-fg mb-1 text-[15px] font-extrabold">
                        {line.name}
                      </h2>
                      <p className="text-primary text-sm font-bold">
                        {formatNaira(line.price)}
                      </p>
                    </div>
                    <QuantityStepper
                      quantity={line.quantity}
                      label={line.name}
                      onIncrement={() =>
                        setQuantity(line.itemId, line.quantity + 1)
                      }
                      onDecrement={() =>
                        setQuantity(line.itemId, line.quantity - 1)
                      }
                    />
                  </li>
                ))}
              </ul>

              <div className="border-success-soft flex items-center gap-3 rounded-2xl border-2 bg-[rgba(74,222,128,0.15)] px-4.5 py-3.5">
                <span className="bg-success flex size-8 flex-none items-center justify-center rounded-full text-white">
                  <CheckIcon size={16} />
                </span>
                <div className="flex-1">
                  {/* The source design put dark green on a light panel; on this
                      dark canvas the same values fall well under 4.5:1, so the
                      greens are lightened instead. */}
                  <p className="text-success text-[13.5px] font-extrabold">
                    Best coupon auto-applied · {coupon.code}
                  </p>
                  <p className="text-success-soft text-[12.5px]">
                    You saved {formatNaira(discountFor(coupon, subtotal))} on this order
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCouponIndex((i) => (i + 1) % COUPONS.length)}
                  title="Switch coupon"
                  aria-label="Try a different coupon"
                  className="border-success-soft text-success bg-surface flex size-8.5 flex-none items-center justify-center rounded-full border-2 transition-transform duration-200 ease-[var(--ease-out-strong)] hover-fine:rotate-90"
                >
                  <RefreshIcon />
                </button>
              </div>
            </section>
          )}

          {/* Step 2 — delivery ---------------------------------------------- */}
          {step === 1 && (
            <section>
              <h1 className="font-display mb-6 text-3xl">
                {isDelivery ? "Delivery" : "Pickup"}
              </h1>

              {isDelivery ? (
                <>
                  <div className="mb-6">
                    <div className="mb-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                      <h2 className="text-[15px] font-extrabold">Delivery address</h2>
                      {deliveryAddress && (
                        <div className="flex gap-4">
                          <button
                            type="button"
                            onClick={detectLocation}
                            disabled={locating}
                            className="text-primary hover:text-primary-light text-[13px] font-bold transition-colors disabled:cursor-progress"
                          >
                            {locating ? "Locating…" : "Use current location"}
                          </button>
                          <button
                            type="button"
                            onClick={addAddress}
                            className="text-primary hover:text-primary-light text-[13px] font-bold transition-colors"
                          >
                            + Add address
                          </button>
                        </div>
                      )}
                    </div>

                    {deliveryAddress ? (
                      <div className="border-hairline bg-surface overflow-hidden rounded-[20px] border-2">
                        {/* Stylised street grid — a real map goes here once the
                            geocoding provider is wired up. */}
                        <div className="bg-surface-alt relative h-35">
                          <svg
                            viewBox="0 0 400 140"
                            preserveAspectRatio="none"
                            className="absolute inset-0 h-full w-full"
                            aria-hidden="true"
                          >
                            <line x1="0" y1="35" x2="400" y2="30" stroke="#26262C" strokeWidth="3" />
                            <line x1="0" y1="90" x2="400" y2="95" stroke="#26262C" strokeWidth="3" />
                            <line x1="90" y1="0" x2="80" y2="140" stroke="#26262C" strokeWidth="3" />
                            <line x1="290" y1="0" x2="300" y2="140" stroke="#26262C" strokeWidth="3" />
                          </svg>
                          <span className="text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-full">
                            <PinIcon size={30} />
                          </span>
                        </div>

                        <div className="flex items-start gap-3.5 p-4.5">
                          <span className="bg-surface-alt text-primary flex size-10 flex-none items-center justify-center rounded-xl">
                            <PinIcon size={19} />
                          </span>
                          <div>
                            <p className="mb-0.75 text-[14.5px] font-extrabold">
                              {deliveryAddress.label}
                            </p>
                            {/* Raw coordinates mean nothing to a customer or a
                                rider, so only the address line is shown. */}
                            <p className="text-fg-subtle text-[13.5px]">
                              {deliveryAddress.line}
                            </p>
                          </div>
                        </div>
                      </div>

                    ) : (
                      <div
                        id="address-needed-note"
                        className="border-hairline bg-surface rounded-[20px] border-2 border-dashed p-5"
                      >
                        <p className="text-fg mb-1 text-[14.5px] font-extrabold">
                          Where should we deliver?
                        </p>
                        <p className="text-fg-subtle mb-4 text-[13.5px] leading-relaxed">
                          Use your current location or add an address. Saved
                          addresses are ready to pick next time.
                        </p>
                        <div className="flex flex-wrap gap-3">
                          <Button size="sm" onClick={detectLocation} disabled={locating}>
                            {locating ? "Locating…" : "Use current location"}
                          </Button>
                          <Button size="sm" variant="outline" onClick={addAddress}>
                            Add an address
                          </Button>
                        </div>
                      </div>
                    )}

                    {addressOptions.length > 1 && (
                      <div
                        role="radiogroup"
                        aria-label="Deliver to"
                        className="mt-3 flex flex-col gap-2"
                      >
                        {addressOptions.map((option) => {
                          const selected = option.id === chosenAddress?.id;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => setAddressChoice(option.id)}
                              className={cn(
                                "flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-colors duration-150",
                                selected
                                  ? "border-primary bg-surface-3"
                                  : "border-hairline bg-surface hover:border-primary",
                              )}
                            >
                              <span className="min-w-0 flex-1">
                                <span className="text-fg block text-[13.5px] font-extrabold">
                                  {option.label}
                                </span>
                                <span className="text-fg-subtle block truncate text-[12.5px]">
                                  {option.line}
                                </span>
                              </span>
                              <span
                                className={cn(
                                  "flex size-5 flex-none items-center justify-center rounded-full text-white",
                                  selected ? "bg-primary" : "bg-hairline",
                                )}
                              >
                                {selected && <CheckIcon size={11} />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {locationError && (
                      <p className="text-danger mt-2 text-xs font-semibold">
                        {locationError}
                      </p>
                    )}
                  </div>

                  <div>
                    <h2 className="mb-3.5 text-[15px] font-extrabold">
                      Drop-off instructions
                    </h2>
                    <div className="mb-3.5 flex flex-wrap gap-2.5">
                      {DROPOFF_PRESETS.map((preset, index) => (
                        <Chip
                          key={preset.label}
                          active={dropoffIndex === index}
                          onClick={() => {
                            setDropoffIndex(index);
                            setInstructions(preset.text);
                          }}
                        >
                          <span aria-hidden="true">{preset.emoji}</span>
                          {preset.label}
                        </Chip>
                      ))}
                    </div>
                    <textarea
                      rows={3}
                      value={instructions}
                      onChange={(event) => {
                        setInstructions(event.target.value);
                        setDropoffIndex(null);
                      }}
                      placeholder="Add more details (gate code, landmark…)"
                      aria-label="Drop-off instructions"
                      className="border-hairline bg-surface text-fg placeholder:text-fg-subtle w-full resize-none rounded-[20px] border-2 p-4 text-sm outline-none"
                    />
                  </div>
                </>
              ) : (
                <div className="border-hairline bg-surface rounded-[20px] border-2 p-5">
                  <h2 className="mb-1.5 text-[14.5px] font-extrabold">
                    Pickup location
                  </h2>
                  <p className="text-fg-subtle mb-1 text-[13.5px]">
                    {restaurant.name} · {restaurant.address}
                  </p>
                  <p className="text-fg-subtle text-[13.5px]">
                    Ready for pickup in ~10 minutes
                  </p>
                </div>
              )}
            </section>
          )}

          {/* Step 3 — payment ------------------------------------------------ */}
          {step === 2 && (
            <section>
              <h1 className="font-display mb-6 text-3xl">Payment</h1>

              {/* Saved cards and the wallet belong to an account, so a guest
                  is asked to sign in instead of being shown someone's. */}
              {!session ? (
                <div className="border-hairline bg-surface mb-7 rounded-[20px] border-2 p-5">
                  <h2 className="text-fg mb-1.5 text-[15px] font-extrabold">
                    Sign in to pay
                  </h2>
                  <p className="text-fg-subtle mb-4 text-[13.5px] leading-relaxed">
                    Your cards and Grub Box wallet live in your account. Your
                    cart and delivery details stay as they are.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <Button size="sm" onClick={() => openAuth("login")}>
                      Sign in
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openAuth("signup")}
                    >
                      Create account
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mb-7">
                  <div
                    role="radiogroup"
                    aria-label="Payment method"
                    className="flex flex-col gap-2.5"
                  >
                    {paymentOptions.map((method) => {
                      const selected = payment.id === method.id;
                      return (
                        <button
                          key={method.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          disabled={method.disabled}
                          onClick={() => setPaymentChoice(method.id)}
                          className={cn(
                            "flex items-center gap-3.5 rounded-2xl border-2 p-4 text-left",
                            "transition-colors duration-150 disabled:cursor-not-allowed",
                            selected
                              ? "border-primary bg-surface-3"
                              : "border-hairline bg-surface enabled:hover:border-primary",
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className="bg-surface-3 flex size-10 flex-none items-center justify-center rounded-xl text-lg"
                          >
                            {method.icon}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className={cn(
                                "block text-[14.5px] font-bold",
                                method.disabled ? "text-fg-subtle" : "text-fg",
                              )}
                            >
                              {method.label}
                            </span>
                            {method.note && (
                              <span className="text-fg-subtle block text-[12.5px]">
                                {method.note}
                              </span>
                            )}
                          </span>
                          <span
                            className={cn(
                              "flex size-5 flex-none items-center justify-center rounded-full text-white",
                              selected ? "bg-primary" : "bg-hairline",
                            )}
                          >
                            {selected && <CheckIcon size={11} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setCardDialogOpen(true)}
                    className="text-primary hover:text-primary-light mt-3 text-[13px] font-bold transition-colors"
                  >
                    {cards.length === 0 ? "+ Add a card" : "+ Add another card"}
                  </button>
                </div>
              )}

              <div className="mb-7">
                <h2 className="mb-3.5 text-[15px] font-extrabold">
                  Add a tip for your rider
                </h2>
                <div className="flex flex-wrap gap-2.5">
                  {TIP_OPTIONS.map((tip) => (
                    <Chip
                      key={tip.label}
                      active={tipPercent === tip.percent}
                      onClick={() => setTipPercent(tip.percent)}
                    >
                      {tip.label}
                    </Chip>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="mb-1 text-[15px] font-extrabold">
                  Add something extra?
                </h2>
                <p className="text-fg-subtle mb-3.5 text-[13px]">
                  Popular last-minute additions
                </p>
                <ul className="rail flex gap-3.5 overflow-x-auto pb-2">
                  {CHECKOUT_ADDONS.map((addon) => {
                    const quantity = quantityOf(addon.id);
                    const item = {
                      id: addon.id,
                      name: addon.name,
                      description: "",
                      price: addon.price,
                      // No photo of its own — not the restaurant’s cover.
                      image: null,
                    };
                    return (
                      <li
                        key={addon.id}
                        className="border-hairline bg-surface w-35 flex-none rounded-[18px] border-2 p-3.5"
                      >
                        <p className="text-primary mb-2 text-[10.5px] font-extrabold tracking-wide uppercase">
                          {addon.category}
                        </p>
                        <h3 className="text-fg mb-1.5 text-[13.5px] leading-snug font-extrabold">
                          {addon.name}
                        </h3>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-fg-muted text-[13px] font-extrabold">
                            {formatNaira(addon.price)}
                          </span>
                          {quantity > 0 ? (
                            <QuantityStepper
                              size="sm"
                              quantity={quantity}
                              label={addon.name}
                              onIncrement={() => add(restaurant, item)}
                              onDecrement={() =>
                                setQuantity(addon.id, quantity - 1)
                              }
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => add(restaurant, item)}
                              aria-label={`Add ${addon.name} to cart`}
                              className="bg-surface-3 text-primary size-6.5 rounded-full text-base font-extrabold transition-transform duration-150 ease-[var(--ease-out-strong)] active:scale-90"
                            >
                              +
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          )}

          <div className="mt-8 flex justify-between gap-4">
            {step > 0 ? (
              <Button variant="outline" onClick={() => setStep(step - 1)}>
                Back
              </Button>
            ) : (
              <span />
            )}

            {step < 2 ? (
              <Button
                size="lg"
                onClick={() => setStep(step + 1)}
                disabled={belowMinimum || (step === 1 && needsAddress)}
                aria-describedby={
                  belowMinimum
                    ? "minimum-order-note"
                    : step === 1 && needsAddress
                      ? "address-needed-note"
                      : undefined
                }
              >
                {step === 0 ? "Continue to Delivery" : "Continue to Payment"}
              </Button>
            ) : (
              <Button
                size="lg"
                onClick={placeOrder}
                disabled={placing || belowMinimum || needsAddress}
                aria-describedby={belowMinimum ? "minimum-order-note" : undefined}
              >
                {placing
                  ? "Placing order…"
                  : session
                    ? "Place Order"
                    : "Sign in to place order"}
              </Button>
            )}
          </div>
        </div>

        {/* Summary ---------------------------------------------------------- */}
        <aside className="border-hairline bg-surface w-full flex-none rounded-3xl border-2 p-6 lg:sticky lg:top-6 lg:w-80">
          <h2 className="mb-4 text-[15px] font-extrabold">Order summary</h2>

          <ul className="text-fg-muted mb-4 flex flex-col gap-2.5 text-[13.5px]">
            {lines.map((line) => (
              <li key={line.itemId} className="flex justify-between gap-3">
                <span className="min-w-0">
                  {line.quantity}× {line.name}
                </span>
                <span className="text-fg flex-none font-bold tabular-nums">
                  {formatNaira(line.price * line.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <div className="bg-hairline mb-4 h-px" />

          <dl className="text-fg-muted mb-4 flex flex-col gap-2.5 text-sm">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd className="text-fg font-bold tabular-nums">
                {formatNaira(totals.subtotal)}
              </dd>
            </div>
            {totals.discount > 0 && (
              <div className="text-success flex justify-between">
                <dt>{coupon.code}</dt>
                <dd className="font-bold tabular-nums">
                  −{formatNaira(totals.discount)}
                </dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt>{isDelivery ? "Delivery fee" : "Pickup"}</dt>
              <dd className="text-fg font-bold tabular-nums">
                {isDelivery ? formatNaira(totals.deliveryFee) : "Free"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt>Service fee</dt>
              <dd className="text-fg font-bold tabular-nums">
                {formatNaira(totals.serviceFee)}
              </dd>
            </div>
            {totals.tip > 0 && (
              <div className="flex justify-between">
                <dt>Rider tip</dt>
                <dd className="text-fg font-bold tabular-nums">
                  {formatNaira(totals.tip)}
                </dd>
              </div>
            )}
          </dl>

          <div className="bg-hairline mb-4 h-px" />

          <div className="text-fg flex justify-between text-[17px] font-extrabold">
            <span>Total</span>
            <span className="tabular-nums">{formatNaira(totals.total)}</span>
          </div>
        </aside>
      </div>

      <SavedAddressDialog
        editing={addressDialogOpen ? "new" : null}
        onClose={() => setAddressDialogOpen(false)}
        onSaved={setAddressChoice}
      />
      <PaymentMethodDialog
        editing={cardDialogOpen ? "new" : null}
        onClose={() => setCardDialogOpen(false)}
        onSaved={setPaymentChoice}
      />
    </>
  );
}
