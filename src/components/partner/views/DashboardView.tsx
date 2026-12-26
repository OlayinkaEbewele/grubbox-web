"use client";

import Link from "next/link";
import { useState } from "react";
import { Panel, StatCard, StatusBadge } from "@/components/partner/Panel";
import { KitchenStatusMenu } from "@/components/partner/dashboard/KitchenStatusMenu";
import { LiveOrders } from "@/components/partner/dashboard/LiveOrders";
import { SoldOutPanel } from "@/components/partner/dashboard/SoldOutPanel";
import { WeekChart } from "@/components/partner/dashboard/WeekChart";
import { ChevronDownIcon } from "@/components/icons";
import {
  COMMISSION_RATE,
  courierLabel,
  PARTNER_PROFILE,
  summarizeItems,
  TODAY_INDEX,
  WEEK_DAYS,
  WEEK_SALES,
  weekSummary,
  type KitchenStatus,
  type PartnerMenuItem,
  type PartnerOrder,
  type RejectReason,
} from "@/lib/data/partner";
import type { AutoAcceptRules } from "@/lib/partner";
import { formatNaira } from "@/lib/format";
import { cn } from "@/lib/cn";

interface DashboardViewProps {
  orders: PartnerOrder[];
  menu: PartnerMenuItem[];
  now: number;
  kitchenStatus: KitchenStatus;
  pausedUntil: number | null;
  onKitchenStatusChange: (status: KitchenStatus) => void;
  onPause: (minutes: number) => void;
  autoAccept: boolean;
  onAutoAcceptChange: (value: boolean) => void;
  autoAcceptRules: AutoAcceptRules;
  onAutoAcceptRulesChange: (patch: Partial<AutoAcceptRules>) => void;
  autoAcceptHold: string | null;
  onAvailabilityChange: (id: string, available: boolean) => void;
  onAccept: (id: string) => void;
  onReject: (id: string, reason: RejectReason) => void;
  onMarkReady: (id: string) => void;
  onHandOver: (id: string) => void;
  onOpenEarnings: () => void;
  onOpenMenu: () => void;
  onOpenSetup: () => void;
  restaurantName: string;
  /** Signed up here, so no history yet: every figure starts empty. */
  fresh: boolean;
  /** Verified, so the kitchen can take orders. */
  live: boolean;
  payoutLabel: string;
}

/**
 * The overview, ordered by what needs the owner soonest:
 *   1. kitchen status — can orders come in at all
 *   2. live orders — anything waiting for a yes, then what's cooking
 *   3. kitchen health — prep time, on-time, rating, stock, today
 *   4. stock switches and this week's orders
 *   5. this week's money — gross, net, and when it's paid
 *   6. recent orders, for looking back
 * Budgets live under Earnings: they're for planning, not for service.
 */
export function DashboardView({
  orders,
  menu,
  now,
  kitchenStatus,
  pausedUntil,
  onKitchenStatusChange,
  onPause,
  autoAccept,
  onAutoAcceptChange,
  autoAcceptRules,
  onAutoAcceptRulesChange,
  autoAcceptHold,
  onAvailabilityChange,
  onAccept,
  onReject,
  onMarkReady,
  onHandOver,
  onOpenEarnings,
  onOpenMenu,
  onOpenSetup,
  restaurantName,
  fresh,
  live,
  payoutLabel,
}: DashboardViewProps) {
  const week = weekSummary();
  const onSale = menu.filter((item) => item.available).length;
  const soldOut = menu.length - onSale;
  const prepTone =
    PARTNER_PROFILE.avgPrepMinutes <= PARTNER_PROFILE.prepTargetMinutes ? "good" : "bad";
  const onTimeTone =
    PARTNER_PROFILE.onTimeRate >= 0.9 ? "good" : PARTNER_PROFILE.onTimeRate >= 0.8 ? "warn" : "bad";
  const recent = orders.filter(
    (order) =>
      order.status === "picked-up" ||
      order.status === "delivered" ||
      order.status === "cancelled",
  );

  const liveEmptyText = !live
    ? "Orders appear here once your business is verified."
    : menu.length === 0
      ? "Add dishes to your menu so customers have something to order."
      : undefined;

  return (
    <div>
      {/* 1 · Status ------------------------------------------------------- */}
      <div className="relative mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display mb-1 text-[28px]">{restaurantName}</h1>
          <p className="text-fg-muted text-sm">
            {!fresh
              ? `Live service · open ${PARTNER_PROFILE.opens} – ${PARTNER_PROFILE.closes}`
              : live
                ? "Verified · ready when your menu is"
                : "Not taking orders yet"}
          </p>
        </div>
        {live ? (
          <KitchenStatusMenu
            status={kitchenStatus}
            pausedUntil={pausedUntil}
            now={now}
            onStatusChange={onKitchenStatusChange}
            onPause={onPause}
          />
        ) : (
          <button
            type="button"
            onClick={onOpenSetup}
            className="text-accent flex items-center gap-2.5 rounded-full bg-[rgba(247,200,115,0.15)] px-4 py-2.25 text-[13px] font-extrabold"
          >
            <span className="bg-accent size-2 rounded-full" />
            Not live · finish verification
          </button>
        )}
      </div>

      {/* 2 · Live orders --------------------------------------------------- */}
      <LiveOrders
        orders={orders}
        menu={menu}
        autoAccept={autoAccept}
        onAutoAcceptChange={onAutoAcceptChange}
        rules={autoAcceptRules}
        onRulesChange={onAutoAcceptRulesChange}
        hold={autoAcceptHold}
        onAccept={onAccept}
        onReject={onReject}
        onMarkReady={onMarkReady}
        onHandOver={onHandOver}
        emptyText={liveEmptyText}
      />

      {/* 3 · Kitchen health ------------------------------------------------- */}
      <SectionTitle id="kitchen-health" title="Kitchen health" note="How service is going" />
      <div className="mb-8 grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        {fresh ? (
          <>
            <StatCard
              label="Avg prep time"
              value="—"
              caption="Shows after your first orders"
            />
            <StatCard
              label="On time"
              value="—"
              caption="Shows after your first orders"
            />
            <StatCard label="Rating" value="New" caption="No reviews yet" />
          </>
        ) : (
          <>
            <StatCard
              label="Avg prep time · today"
              value={`${PARTNER_PROFILE.avgPrepMinutes} min`}
              tone={prepTone}
              caption={`Target ${PARTNER_PROFILE.prepTargetMinutes} min, accept to handover`}
            />
            <StatCard
              label="On time · last 7 days"
              value={`${Math.round(PARTNER_PROFILE.onTimeRate * 100)}%`}
              tone={onTimeTone}
              caption="Handed over within the prep window"
            />
            <StatCard
              label="Rating"
              value={`${PARTNER_PROFILE.rating} ★`}
              caption={`From ${PARTNER_PROFILE.reviews} reviews`}
            />
          </>
        )}
        {menu.length === 0 ? (
          <StatCard
            label="Menu"
            value="0 dishes"
            caption={
              <button
                type="button"
                onClick={onOpenMenu}
                className="text-primary hover:text-primary-light font-extrabold transition-colors"
              >
                Add your dishes →
              </button>
            }
          />
        ) : (
          <StatCard
            label="Menu · today"
            value={`${onSale} of ${menu.length}`}
            tone={soldOut > 0 ? "warn" : "good"}
            caption={
              soldOut === 0
                ? "Every dish on sale"
                : `${soldOut} sold out — see Sold out today`
            }
          />
        )}
      </div>

      {/* 4 · Stock + orders this week --------------------------------------- */}
      <div className="mb-8 grid grid-cols-1 gap-5 xl:grid-cols-[1fr_1.3fr]">
        <SoldOutPanel
          menu={menu}
          onAvailabilityChange={onAvailabilityChange}
          onOpenMenu={onOpenMenu}
        />
        <WeekChart empty={fresh} />
      </div>

      {/* 5 · Money ----------------------------------------------------------- */}
      <SectionTitle
        id="week-money"
        title="This week's money"
        note={
          fresh
            ? "Fills in as orders come in."
            : "Mon – today. Today is still trading, so these grow until close."
        }
      />
      <div className="mb-8 grid gap-5 md:grid-cols-3">
        {fresh ? (
          <>
            <StatCard label="Gross sales" value={formatNaira(0)} caption="No sales yet" />
            <StatCard
              label="Your net earnings"
              value={formatNaira(0)}
              caption={`After Grub Box's ${Math.round(COMMISSION_RATE * 100)}% commission`}
            />
          </>
        ) : (
          <>
            <StatCard
              label="Gross sales"
              value={formatNaira(week.gross)}
              delta={{ percent: week.grossChange, against: `${week.comparedSpan} last week` }}
              caption="What customers paid for food"
            >
              <DailyTrend />
            </StatCard>
            <StatCard
              label="Your net earnings"
              value={formatNaira(week.net)}
              caption={`After Grub Box's ${Math.round(COMMISSION_RATE * 100)}% commission (${formatNaira(week.commission)})`}
            />
          </>
        )}
        <Panel className="flex flex-col p-5.5">
          <h3 className="text-fg-muted mb-2 text-[12.5px] font-bold">Next payout</h3>
          <p className="text-[26px] leading-tight font-extrabold">
            {fresh ? "—" : PARTNER_PROFILE.nextPayoutDate}
          </p>
          <p className="text-fg-subtle mt-1.5 text-[12.5px] leading-snug font-semibold">
            {fresh
              ? `Paid on the 1st, once you have sales · ${payoutLabel}`
              : `${formatNaira(PARTNER_PROFILE.availableBalance)} settled and waiting · to ${PARTNER_PROFILE.bank}`}
          </p>
          <button
            type="button"
            onClick={onOpenEarnings}
            className="text-primary hover:text-primary-light mt-auto self-start pt-3 text-[12.5px] font-extrabold transition-colors"
          >
            Earnings & budget →
          </button>
        </Panel>
      </div>

      {/* 6 · Recent ---------------------------------------------------------- */}
      <RecentOrders orders={recent} />
    </div>
  );
}

function SectionTitle({ id, title, note }: { id: string; title: string; note: string }) {
  return (
    <div className="mb-3.5">
      <h2 id={id} className="mb-1 text-[17px] font-extrabold">
        {title}
      </h2>
      <p className="text-fg-muted text-[13px]">{note}</p>
    </div>
  );
}

/**
 * Daily gross sales as a small line, with its ends named so it reads as
 * Monday-to-today rather than a squiggle. Today's last stretch is dashed:
 * it's a figure still growing.
 */
function DailyTrend() {
  const values = WEEK_SALES.slice(0, TODAY_INDEX + 1);
  const max = Math.max(...values);
  const x = (i: number) => Math.round((i / (values.length - 1)) * 70);
  const y = (v: number) => 28 - Math.round((v / max) * 24);
  const complete = values.slice(0, TODAY_INDEX).map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const last = TODAY_INDEX;

  return (
    <figure className="flex flex-none flex-col items-stretch">
      <svg
        width="72"
        height="30"
        viewBox="0 0 72 30"
        role="img"
        aria-label={`Gross sales by day: ${values
          .map((v, i) => `${i === TODAY_INDEX ? "today so far" : WEEK_DAYS[i]} ${formatNaira(v)}`)
          .join(", ")}`}
      >
        <polyline points={complete} fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="stroke-success" />
        <line
          x1={x(last - 1)}
          y1={y(values[last - 1])}
          x2={x(last)}
          y2={y(values[last])}
          strokeWidth="2"
          strokeDasharray="3 3"
          strokeLinecap="round"
          className="stroke-success"
        />
        <circle cx={x(last)} cy={y(values[last])} r="2.5" className="fill-success" />
      </svg>
      <figcaption aria-hidden="true" className="text-fg-subtle mt-0.5 flex justify-between text-[10px] font-bold">
        <span>Mon</span>
        <span>Today</span>
      </figcaption>
    </figure>
  );
}

/** Finished orders: handed over, delivered or cancelled. */
function RecentOrders({ orders: recent }: { orders: PartnerOrder[] }) {
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <>
      <h2 className="mb-4 text-[17px] font-extrabold">Recent orders</h2>
      <Panel className="overflow-hidden">
        {recent.length === 0 && (
          <p className="text-fg-subtle p-8 text-center text-[13.5px]">
            Finished orders will be listed here.
          </p>
        )}
        <ul>
          {recent.map((order) => {
            const isOpen = expanded === order.id;
            return (
              <li key={order.id}>
                <button
                  type="button"
                  onClick={() => setExpanded(isOpen ? null : order.id)}
                  aria-expanded={isOpen}
                  className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-white/6 px-5.5 py-4 text-left"
                >
                  <span className="min-w-0 flex-1 basis-56">
                    <span className="text-fg block text-[14.5px] font-bold">
                      #{order.id} · {summarizeItems(order.items)}
                    </span>
                    <span className="text-fg-subtle mt-0.5 block text-[12.5px]">
                      {order.time} ·{" "}
                      {order.status === "cancelled" && order.rejectReason
                        ? `Rejected: ${order.rejectReason}`
                        : courierLabel(order)}
                    </span>
                  </span>
                  <span className="flex flex-none items-center gap-4">
                    <span className="text-fg text-sm font-bold tabular-nums">
                      {formatNaira(order.total)}
                    </span>
                    <StatusBadge status={order.status} />
                    <ChevronDownIcon
                      size={14}
                      className={cn(
                        "text-fg-subtle transition-transform duration-200 ease-[var(--ease-out-strong)]",
                        isOpen && "rotate-180",
                      )}
                    />
                  </span>
                </button>

                {isOpen && (
                  <div className="bg-canvas border-b border-white/6 px-5.5 pt-1 pb-4.5">
                    <ul>
                      {order.items.map((item) => (
                        <li key={item.name} className="text-fg-muted py-1.25 text-[13.5px]">
                          {item.quantity}× {item.name}
                          {item.note && ` — ${item.note}`}
                        </li>
                      ))}
                    </ul>
                    <Link
                      href={`/partner/dashboard/orders/${order.id}/receipt`}
                      className="bg-surface-3 border-hairline text-fg mt-2.5 inline-block rounded-full border-2 px-4 py-2 text-[12.5px] font-extrabold transition-transform duration-150 ease-[var(--ease-out-strong)] active:scale-97"
                    >
                      Print receipt
                    </Link>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
    </>
  );
}
