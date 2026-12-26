"use client";

import { useCallback, useEffect, useState } from "react";
import { OnboardingDialog } from "./OnboardingDialog";
import { PartnerSidebar, type PartnerView } from "./PartnerSidebar";
import { DashboardView } from "./views/DashboardView";
import { EarningsView } from "./views/EarningsView";
import { MenuView } from "./views/MenuView";
import { OrdersView } from "./views/OrdersView";
import { SettingsView } from "./views/SettingsView";
import { AlertIcon } from "@/components/icons";
import {
  allItemsAvailable,
  INITIAL_PARTNER_ORDERS,
  PARTNER_PROFILE,
  type PartnerOrder,
  type RejectReason,
} from "@/lib/data/partner";
import {
  useAutoAccept,
  useAutoAcceptRules,
  useKitchenStatus,
  usePartnerAuth,
  usePartnerKyc,
  usePartnerMenu,
  type AutoAcceptRules,
} from "@/lib/partner";
import { PartnerSignedOut } from "./PartnerSignedOut";
import type { Restaurant } from "@/lib/types";

/** Seconds a new order is held before auto-accept fires. */
const AUTO_ACCEPT_DELAY = 2;
/** Prep window granted when an order is accepted. */
const PREP_WINDOW = 900;

/** Cooking, or cooked and waiting — what counts against the kitchen's limit. */
const inKitchen = (order: PartnerOrder) =>
  order.status === "preparing" || order.status === "ready";

const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/**
 * Why auto-accept won't take the next order, or null if it will. The timer
 * that does the accepting and the line that explains it both use this, so
 * what the owner reads is what the kitchen does.
 */
function holdReason(cooking: number, rules: AutoAcceptRules, hour: number): string | null {
  if (hour < rules.startHour || hour >= rules.endHour) {
    return `Outside your auto-accept hours (${hourLabel(rules.startHour)}–${hourLabel(rules.endHour)})`;
  }
  if (cooking >= rules.maxConcurrent) {
    return `${cooking} orders already in the kitchen — your limit is ${rules.maxConcurrent}`;
  }
  return null;
}

interface PartnerDashboardProps {
  /** The kitchen's customer listing — the defaults its settings start from. */
  listing: Pick<Restaurant, "slug" | "name" | "minimumOrder">;
}

export function PartnerDashboard({ listing }: PartnerDashboardProps) {
  const { session, hydrated, accountId, isDemo, account } = usePartnerAuth();

  if (!hydrated || !session || !accountId) {
    return <PartnerSignedOut pending={!hydrated} />;
  }

  // Keyed by restaurant, so signing into another one starts its screen,
  // timers and setup state afresh rather than carrying the last one's over.
  return (
    <PartnerWorkspace
      key={accountId}
      accountId={accountId}
      isDemo={isDemo}
      restaurantName={session.restaurantName}
      listing={
        isDemo
          ? listing
          : { slug: accountId, name: session.restaurantName, minimumOrder: 0 }
      }
      address={isDemo ? PARTNER_PROFILE.address : account?.city ?? ""}
    />
  );
}

interface PartnerWorkspaceProps extends PartnerDashboardProps {
  accountId: string;
  /** The ready-made Bukka Hut kitchen, rather than a restaurant signed up here. */
  isDemo: boolean;
  restaurantName: string;
  address: string;
}

function PartnerWorkspace({
  accountId,
  isDemo,
  restaurantName,
  listing,
  address,
}: PartnerWorkspaceProps) {
  const [view, setView] = useState<PartnerView>("dashboard");
  // The live feed stays in memory: its timers tick every second, so
  // persisting it would mean writing to storage 60 times a minute. A
  // restaurant that has just signed up has had no orders.
  const [orders, setOrders] = useState<PartnerOrder[]>(() =>
    isDemo ? INITIAL_PARTNER_ORDERS : [],
  );
  const { menu, setAvailable: setItemAvailable } = usePartnerMenu(accountId);
  const kyc = usePartnerKyc(accountId);
  const {
    status: kitchenStatus,
    pausedUntil,
    setStatus: setKitchenStatus,
    pauseFor,
  } = useKitchenStatus();
  const { autoAccept, setAutoAccept } = useAutoAccept();
  const { rules, setRules } = useAutoAcceptRules();
  // The screen's clock, for anything shown against the time of day.
  const [now, setNow] = useState(() => Date.now());

  // Opens by itself until the restaurant is verified, then never again.
  const [onboardingOpen, setOnboardingOpen] = useState(!kyc.verified);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  // One second-hand for the whole screen: countdowns tick (accept-by, prep,
  // courier arrival), and new orders auto-accept within the owner's rules.
  useEffect(() => {
    const timer = setInterval(() => {
      const hour = new Date().getHours();
      setNow(Date.now());
      setOrders((current) => {
        // Counted as orders are taken, so two in one tick can't both slip
        // under the limit.
        let cooking = current.filter(inKitchen).length;

        return current.map((order) => {
          let next = order;

          if (next.prepSeconds != null && next.prepSeconds > 0) {
            next = { ...next, prepSeconds: next.prepSeconds - 1 };
          }
          // Below zero on purpose: overdue shows as how long overdue.
          if (next.status === "new" && next.acceptSeconds != null) {
            next = { ...next, acceptSeconds: next.acceptSeconds - 1 };
          }
          if (next.courier === "enroute" && next.courierEtaSeconds != null) {
            const eta = next.courierEtaSeconds - 1;
            next =
              eta <= 0
                ? { ...next, courier: "arrived", courierEtaSeconds: undefined }
                : { ...next, courierEtaSeconds: eta };
          }

          const eligible =
            next.status === "new" &&
            autoAccept &&
            allItemsAvailable(next, menu) &&
            holdReason(cooking, rules, hour) === null;

          if (eligible) {
            const remaining =
              next.autoAcceptIn == null ? AUTO_ACCEPT_DELAY : next.autoAcceptIn - 1;
            if (remaining > 0) return { ...next, autoAcceptIn: remaining };

            cooking += 1;
            return {
              ...next,
              status: "preparing",
              prepSeconds: PREP_WINDOW,
              courier: "unassigned",
              autoAcceptIn: undefined,
              acceptSeconds: undefined,
            };
          }

          // Auto-accept was switched off, an item sold out, or a guardrail
          // kicked in mid-countdown.
          return next.autoAcceptIn != null ? { ...next, autoAcceptIn: undefined } : next;
        });
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [autoAccept, menu, rules]);

  // A timed pause reopens the kitchen on its own.
  useEffect(() => {
    if (pausedUntil == null) return;
    const timer = setTimeout(
      () => setKitchenStatus("open"),
      Math.max(0, pausedUntil - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [pausedUntil, setKitchenStatus]);

  const update = useCallback(
    (id: string, patch: Partial<PartnerOrder>) =>
      setOrders((current) =>
        current.map((order) => (order.id === id ? { ...order, ...patch } : order)),
      ),
    [],
  );

  const accept = useCallback(
    (id: string) =>
      update(id, {
        status: "preparing",
        prepSeconds: PREP_WINDOW,
        courier: "unassigned",
        acceptSeconds: undefined,
      }),
    [update],
  );
  const reject = useCallback(
    (id: string, reason: RejectReason) =>
      update(id, {
        status: "cancelled",
        time: "just now",
        rejectReason: reason,
        acceptSeconds: undefined,
        courier: "none",
      }),
    [update],
  );
  const markReady = useCallback(
    (id: string) => update(id, { status: "ready", prepSeconds: undefined }),
    [update],
  );
  const handOver = useCallback(
    (id: string) => update(id, { status: "picked-up", time: "just now" }),
    [update],
  );

  const pending = orders.filter((order) => order.status === "new").length;
  const hold = holdReason(
    orders.filter(inKitchen).length,
    rules,
    new Date(now).getHours(),
  );

  const payout = kyc.kyc.payout;
  const payoutLabel = payout
    ? `${payout.bank} · ${payout.accountNumber}`
    : "No payout account yet";

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <PartnerSidebar view={view} onSelect={setView} badges={{ orders: pending }} />

      <main className="min-w-0 flex-1 px-6 py-6 pb-10 lg:px-10">
        {!kyc.verified && !bannerDismissed && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-[rgba(247,200,115,0.3)] bg-[rgba(247,200,115,0.12)] px-5 py-3.5">
            <p className="flex items-center gap-3 text-[13.5px] font-bold">
              <AlertIcon className="text-accent flex-none" />
              Verify your business to start taking orders ·{" "}
              {kyc.stepsLeft === 1 ? "1 step left" : `${kyc.stepsLeft} steps left`}
            </p>
            <div className="flex flex-none items-center gap-4">
              <button
                type="button"
                onClick={() => setOnboardingOpen(true)}
                className="bg-accent text-canvas rounded-full px-4.5 py-2.25 text-[13px] font-extrabold transition-transform duration-150 ease-[var(--ease-out-strong)] active:scale-97"
              >
                Continue setup
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dismiss setup reminder"
                className="text-fg-subtle hover:text-fg text-lg leading-none transition-colors"
              >
                ×
              </button>
            </div>
          </div>
        )}

        {view === "dashboard" && (
          <DashboardView
            orders={orders}
            menu={menu}
            now={now}
            kitchenStatus={kitchenStatus}
            pausedUntil={pausedUntil}
            onKitchenStatusChange={setKitchenStatus}
            onPause={pauseFor}
            autoAccept={autoAccept}
            onAutoAcceptChange={setAutoAccept}
            autoAcceptRules={rules}
            onAutoAcceptRulesChange={setRules}
            autoAcceptHold={hold}
            onAvailabilityChange={setItemAvailable}
            onAccept={accept}
            onReject={reject}
            onMarkReady={markReady}
            onHandOver={handOver}
            onOpenEarnings={() => setView("earnings")}
            onOpenMenu={() => setView("menu")}
            onOpenSetup={() => setOnboardingOpen(true)}
            restaurantName={restaurantName}
            fresh={!isDemo}
            live={kyc.verified}
            payoutLabel={payoutLabel}
          />
        )}
        {view === "orders" && <OrdersView orders={orders} />}
        {view === "menu" && (
          <MenuView menu={menu} onToggle={setItemAvailable} />
        )}
        {view === "earnings" && <EarningsView fresh={!isDemo} payoutLabel={payoutLabel} />}
        {view === "settings" && (
          <SettingsView
            listing={listing}
            restaurantName={restaurantName}
            address={address}
            payoutLabel={payout ? payoutLabel : ""}
          />
        )}
      </main>

      <OnboardingDialog
        open={onboardingOpen}
        accountId={accountId}
        restaurantName={restaurantName}
        onDismiss={() => setOnboardingOpen(false)}
        onFinish={(next) => {
          setOnboardingOpen(false);
          setView(next);
        }}
      />
    </div>
  );
}
