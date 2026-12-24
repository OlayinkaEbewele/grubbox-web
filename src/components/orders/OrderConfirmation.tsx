"use client";

import { ButtonLink } from "@/components/ui/Button";
import { OrderConfirmationSkeleton } from "@/components/orders/OrderSkeletons";
import { SignInPrompt } from "@/components/auth/SignInPrompt";
import { useAuth } from "@/lib/auth";
import { orderProgress, useNow, useOrder, useOrdersHydrated } from "@/lib/orders";
import { formatClock, formatNaira } from "@/lib/format";
import { cn } from "@/lib/cn";

export function OrderConfirmation({ orderId }: { orderId: string }) {
  // Orders live in localStorage for now, so they only resolve on the client.
  const order = useOrder(orderId);
  const hydrated = useOrdersHydrated();
  const { session } = useAuth();
  const now = useNow();

  if (!hydrated) {
    return (
      <div className="mx-auto w-full max-w-focus px-6 pt-6 pb-page-bottom">
        <OrderConfirmationSkeleton />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto w-full max-w-focus px-6 pt-6 pb-page-bottom">
        <SignInPrompt
          title="Sign in to see this order"
          description="Orders, receipts and live tracking are tied to your account."
        />
      </div>
    );
  }

  if (!order) {
    return (
      <main className="mx-auto flex w-full max-w-focus flex-1 flex-col items-center justify-center px-6 py-section text-center">
        <h1 className="font-display text-fg mb-3 text-3xl">
          We can&rsquo;t find that order
        </h1>
        <p className="text-fg-subtle mb-8 text-[15px]">
          It may have been placed on another device.
        </p>
        <ButtonLink href="/browse" size="lg">
          Browse food
        </ButtonLink>
      </main>
    );
  }

  const progress = orderProgress(order, now);
  const isDelivery = order.fulfillment === "delivery";
  const eta = progress.active
    ? `~${formatClock(progress.arrivesAt)}`
    : progress.current.label;

  return (
    <>
      <main className="mx-auto flex w-full max-w-focus flex-1 flex-col items-center px-6 pt-6 pb-page-bottom text-center">
        <div className="pop-in mb-7 flex size-24 items-center justify-center rounded-full bg-[rgba(74,222,128,0.15)]">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M20 6 9 17l-5-5"
              stroke="var(--color-success)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="draw-check"
            />
          </svg>
        </div>

        <h1 className="font-display mb-2.5 text-[32px]">Order confirmed!</h1>
        <p className="text-fg-subtle mb-8 max-w-[400px] text-[15px] leading-relaxed">
          {order.restaurantName} has your order.{" "}
          {isDelivery
            ? "We’ll let you know the moment it’s on its way."
            : "We’ll let you know when it’s ready to collect."}
        </p>

        <section className="border-hairline bg-surface mb-6 w-full rounded-3xl border-2 p-6 text-left">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-fg-subtle mb-0.5 text-xs font-semibold">
                Order number
              </h2>
              <p className="text-fg text-base font-extrabold">#{order.id}</p>
            </div>
            <div className="text-right">
              <h2 className="text-fg-subtle mb-0.5 text-xs font-semibold">
                {isDelivery ? "Estimated arrival" : "Ready for pickup"}
              </h2>
              <p className="text-primary text-base font-extrabold">{eta}</p>
            </div>
          </div>

          <ol className="mb-5 flex items-center gap-1.5" aria-label="Order progress">
            {progress.stages.map((stage) => (
              <li
                key={stage.key}
                aria-current={stage.current ? "step" : undefined}
                className={cn(
                  "h-1.5 flex-1 rounded-full transition-colors duration-500",
                  stage.reached ? "bg-primary" : "bg-hairline",
                )}
              >
                <span className="sr-only">
                  {stage.label}
                  {stage.reached ? " (done)" : ""}
                </span>
              </li>
            ))}
          </ol>

          <div
            aria-hidden="true"
            className="text-fg-subtle mb-6 flex justify-between text-[11.5px] font-bold"
          >
            {progress.stages.map((stage) => (
              <span key={stage.key} className={stage.current ? "text-primary" : undefined}>
                {stage.label}
              </span>
            ))}
          </div>

          <div className="bg-hairline mb-5 h-px" />

          <ul className="text-fg-muted mb-4 flex flex-col gap-2.5 text-[13.5px]">
            {order.lines.map((line) => (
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

          <div className="text-fg flex justify-between text-base font-extrabold">
            <span>Total paid</span>
            <span className="tabular-nums">{formatNaira(order.totals.total)}</span>
          </div>
        </section>

        <div className="flex w-full gap-3.5">
          <ButtonLink
            href={`/orders/${order.id}/tracking`}
            size="lg"
            className="flex-1"
          >
            Track Order
          </ButtonLink>
          <ButtonLink href="/orders" variant="outline" size="lg" className="flex-1">
            My Orders
          </ButtonLink>
        </div>
      </main>
    </>
  );
}
