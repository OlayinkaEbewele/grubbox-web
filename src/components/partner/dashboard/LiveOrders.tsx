"use client";

import { useState } from "react";
import { Toggle } from "@/components/ui/Toggle";
import { AlertIcon, ChevronDownIcon } from "@/components/icons";
import {
  ACCEPT_WINDOW_SECONDS,
  allItemsAvailable,
  courierLabel,
  formatCountdown,
  REJECT_REASONS,
  summarizeItems,
  type PartnerMenuItem,
  type PartnerOrder,
  type RejectReason,
} from "@/lib/data/partner";
import type { AutoAcceptRules } from "@/lib/partner";
import { formatNaira, pluralize } from "@/lib/format";
import { cn } from "@/lib/cn";

const URGENCY: Record<PartnerOrder["status"], number> = {
  new: 0,
  ready: 1,
  preparing: 2,
  "picked-up": 3,
  delivered: 4,
  cancelled: 5,
};

/**
 * Most urgent first: orders waiting for a yes or no (least time left on
 * top), then cooked food waiting for a courier, then what's still cooking
 * (closest to its handover time first).
 */
function byUrgency(a: PartnerOrder, b: PartnerOrder): number {
  if (URGENCY[a.status] !== URGENCY[b.status]) return URGENCY[a.status] - URGENCY[b.status];
  if (a.status === "new") return (a.acceptSeconds ?? 0) - (b.acceptSeconds ?? 0);
  return (a.prepSeconds ?? 0) - (b.prepSeconds ?? 0);
}

interface LiveOrdersProps {
  orders: PartnerOrder[];
  menu: PartnerMenuItem[];
  autoAccept: boolean;
  onAutoAcceptChange: (value: boolean) => void;
  rules: AutoAcceptRules;
  onRulesChange: (patch: Partial<AutoAcceptRules>) => void;
  /** Why auto-accept is holding off, if it is. */
  hold: string | null;
  onAccept: (id: string) => void;
  onReject: (id: string, reason: RejectReason) => void;
  onMarkReady: (id: string) => void;
  onHandOver: (id: string) => void;
  /** Replaces the empty message, e.g. before the kitchen can take orders. */
  emptyText?: string;
}

export function LiveOrders({
  orders,
  menu,
  autoAccept,
  onAutoAcceptChange,
  rules,
  onRulesChange,
  hold,
  onAccept,
  onReject,
  onMarkReady,
  onHandOver,
  emptyText = "No live orders right now. New ones appear here first.",
}: LiveOrdersProps) {
  const live = orders
    .filter((o) => o.status === "new" || o.status === "preparing" || o.status === "ready")
    .sort(byUrgency);
  const waiting = live.filter((o) => o.status === "new").length;
  const cooking = live.length - waiting;

  return (
    <section aria-labelledby="live-orders-title" className="mb-8">
      <div className="mb-3.5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="live-orders-title" className="mb-1 text-[17px] font-extrabold">
            Live orders
          </h2>
          <p className="text-fg-muted text-[13px]">
            {waiting > 0 ? (
              <span className="text-primary font-extrabold">
                {waiting} waiting for you
              </span>
            ) : (
              "Nothing waiting for you"
            )}
            {" · "}
            {cooking} in the kitchen
          </p>
        </div>

        <AutoAcceptControl
          on={autoAccept}
          onChange={onAutoAcceptChange}
          rules={rules}
          onRulesChange={onRulesChange}
          hold={hold}
        />
      </div>

      <ul className="flex flex-col gap-3">
        {live.map((order) => (
          <li key={order.id}>
            {order.status === "new" ? (
              <PendingOrder
                order={order}
                menu={menu}
                autoAccepting={autoAccept && hold === null && allItemsAvailable(order, menu)}
                onAccept={onAccept}
                onReject={onReject}
              />
            ) : (
              <KitchenOrder order={order} onMarkReady={onMarkReady} onHandOver={onHandOver} />
            )}
          </li>
        ))}

        {live.length === 0 && (
          <li className="bg-surface-alt border-hairline text-fg-subtle rounded-[18px] border-2 p-8 text-center text-[13.5px]">
            {emptyText}
          </li>
        )}
      </ul>
    </section>
  );
}

// --- pending ---------------------------------------------------------------

function PendingOrder({
  order,
  menu,
  autoAccepting,
  onAccept,
  onReject,
}: {
  order: PartnerOrder;
  menu: PartnerMenuItem[];
  autoAccepting: boolean;
  onAccept: (id: string) => void;
  onReject: (id: string, reason: RejectReason) => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const left = order.acceptSeconds ?? ACCEPT_WINDOW_SECONDS;
  const overdue = left < 0;
  // Anything ordered that the kitchen has since marked sold out.
  const soldOut = order.items.filter(
    (item) => menu.find((dish) => dish.name === item.name)?.available === false,
  );

  return (
    <div className="bg-surface-alt border-primary rounded-[18px] border-2 p-4.5 px-5.5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <span aria-hidden="true" className="soundwave flex flex-none items-center gap-0.75">
          <span className="bg-primary block h-4 w-1 rounded-sm" />
          <span className="bg-primary block h-4 w-1 rounded-sm" />
          <span className="bg-primary block h-4 w-1 rounded-sm" />
        </span>

        <div className="min-w-40 flex-1">
          <p className="text-[15px] font-extrabold">
            #{order.id} · {summarizeItems(order.items)}
          </p>
          <p className="text-fg-muted mt-0.5 text-[12.5px]">
            {formatNaira(order.total)}
            {order.items.some((item) => item.note) &&
              ` · Note: ${order.items.find((item) => item.note)?.note}`}
          </p>
        </div>

        {/* The acceptance clock. Green, then amber under a minute, then red. */}
        <p
          className={cn(
            "flex flex-none items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-extrabold tabular-nums",
            overdue || left < 30
              ? "bg-[rgba(248,113,113,0.15)] text-danger"
              : left < 60
                ? "bg-[rgba(247,200,115,0.15)] text-accent"
                : "bg-[rgba(74,222,128,0.15)] text-success",
          )}
        >
          {overdue
            ? `Overdue ${formatCountdown(-left)}`
            : `Accept within ${formatCountdown(left)}`}
        </p>

        {autoAccepting ? (
          <p className="text-success flex flex-none items-center gap-2 rounded-full bg-[rgba(74,222,128,0.12)] px-4 py-2 text-[13px] font-extrabold">
            ✓ Auto-accepting — all items in stock
          </p>
        ) : (
          !rejecting && (
            <div className="flex flex-none gap-2.5">
              <button
                type="button"
                onClick={() => setRejecting(true)}
                className="bg-surface-3 text-danger rounded-full border-2 border-[rgba(248,113,113,0.35)] px-4.5 py-2.5 text-[13px] font-extrabold transition-transform duration-150 ease-[var(--ease-out-strong)] active:scale-97"
              >
                Reject
              </button>
              <button
                type="button"
                onClick={() => onAccept(order.id)}
                className="bg-success text-canvas rounded-full px-5 py-2.5 text-[13px] font-extrabold transition-transform duration-150 ease-[var(--ease-out-strong)] active:scale-97"
              >
                Accept order
              </button>
            </div>
          )
        )}
      </div>

      {soldOut.length > 0 && (
        <p className="text-accent mt-3 flex items-center gap-2 text-[12.5px] font-bold">
          <AlertIcon size={14} className="flex-none" />
          {soldOut.map((item) => item.name).join(", ")}{" "}
          {soldOut.length === 1 ? "is" : "are"} marked sold out today. Reject, or
          switch it back on under Sold out today.
        </p>
      )}

      {rejecting && (
        <div className="border-hairline mt-3.5 border-t pt-3.5">
          <p className="text-fg mb-1 text-[13px] font-extrabold">Why are you turning it down?</p>
          <p className="text-fg-subtle mb-3 text-xs">
            The customer sees this. Rejections count against your acceptance rate,
            so a sold-out item is better marked before orders come in.
          </p>
          <div className="flex flex-wrap gap-2">
            {REJECT_REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                onClick={() => onReject(order.id, reason)}
                className="bg-surface-3 border-hairline hover:border-danger text-fg rounded-full border-2 px-3.5 py-2 text-[12.5px] font-bold transition-colors"
              >
                {reason}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setRejecting(false)}
              className="text-fg-muted hover:text-fg px-3 py-2 text-[12.5px] font-bold transition-colors"
            >
              Keep order
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// --- cooking / ready -------------------------------------------------------

/** Green with time to spare, amber under five minutes, red under two. */
function prepTone(seconds: number | undefined): string {
  if (seconds == null) return "bg-[rgba(74,222,128,0.15)] text-success";
  if (seconds < 120) return "bg-[rgba(248,113,113,0.15)] text-danger";
  if (seconds < 300) return "bg-[rgba(247,200,115,0.15)] text-accent";
  return "bg-[rgba(74,222,128,0.15)] text-success";
}

function KitchenOrder({
  order,
  onMarkReady,
  onHandOver,
}: {
  order: PartnerOrder;
  onMarkReady: (id: string) => void;
  onHandOver: (id: string) => void;
}) {
  const ready = order.status === "ready";
  const courierHere = order.courier === "arrived";

  return (
    <div
      className={cn(
        "bg-surface-alt flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[18px] border-2 p-4.5 px-5.5",
        ready ? "border-[rgba(74,222,128,0.45)]" : "border-hairline",
      )}
    >
      <div className="min-w-40 flex-1">
        <p className="text-[15px] font-extrabold">
          #{order.id} · {summarizeItems(order.items)}
        </p>
        <p className="text-fg-muted mt-0.5 flex flex-wrap items-center gap-x-2 text-[12.5px]">
          <span>{formatNaira(order.total)}</span>
          <span aria-hidden="true">·</span>
          <span>{courierLabel(order)}</span>
          {order.courierPhone && (
            <a
              href={`tel:${order.courierPhone.replace(/\s/g, "")}`}
              className="text-primary hover:text-primary-light font-bold transition-colors"
            >
              Call {order.courierName?.split(" ")[0] ?? "driver"}
            </a>
          )}
        </p>
      </div>

      {ready ? (
        <p className="text-success flex flex-none items-center gap-2 rounded-full bg-[rgba(74,222,128,0.15)] px-3.5 py-2 text-[13px] font-extrabold">
          ✓ Ready for pickup
        </p>
      ) : (
        <p
          className={cn(
            "flex flex-none items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-extrabold tabular-nums",
            prepTone(order.prepSeconds),
          )}
        >
          {order.prepSeconds != null && order.prepSeconds > 0
            ? `Hand over in ${formatCountdown(order.prepSeconds)}`
            : "Due now"}
        </p>
      )}

      {ready ? (
        <button
          type="button"
          onClick={() => onHandOver(order.id)}
          disabled={!courierHere}
          title={courierHere ? undefined : "The courier hasn't arrived yet"}
          className="bg-primary text-canvas flex-none rounded-full px-5 py-2.5 text-[13px] font-extrabold transition-transform duration-150 ease-[var(--ease-out-strong)] active:scale-97 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {courierHere ? "Handed to courier" : "Waiting for courier"}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onMarkReady(order.id)}
          className="bg-surface-3 border-hairline text-fg hover:border-success flex-none rounded-full border-2 px-5 py-2.5 text-[13px] font-extrabold transition-[transform,border-color] duration-150 ease-[var(--ease-out-strong)] active:scale-97"
        >
          Mark ready
        </button>
      )}
    </div>
  );
}

// --- auto-accept -----------------------------------------------------------

const HOURS = Array.from({ length: 25 }, (_, hour) => hour);
const LIMITS = [1, 2, 3, 4, 5, 6, 8, 10];
const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

function AutoAcceptControl({
  on,
  onChange,
  rules,
  onRulesChange,
  hold,
}: {
  on: boolean;
  onChange: (value: boolean) => void;
  rules: AutoAcceptRules;
  onRulesChange: (patch: Partial<AutoAcceptRules>) => void;
  hold: string | null;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <div className="bg-surface-alt border-hairline w-full max-w-sm flex-none rounded-2xl border-2 px-4 py-3 sm:w-auto">
      <div className="flex items-center justify-between gap-4">
        <Toggle
          checked={on}
          onChange={onChange}
          label="Auto-accept orders with items in stock"
          showLabel
        />
      </div>

      <button
        type="button"
        onClick={() => setEditing((value) => !value)}
        aria-expanded={editing}
        className="text-fg-muted hover:text-fg mt-2 flex items-center gap-1.5 text-[12px] font-bold transition-colors"
      >
        Up to {rules.maxConcurrent} at once · {hourLabel(rules.startHour)}–
        {hourLabel(rules.endHour)}
        <ChevronDownIcon
          size={12}
          className={cn("transition-transform duration-200", editing && "rotate-180")}
        />
      </button>

      {on && hold && (
        <p className="text-accent mt-1.5 text-[12px] font-bold">Holding off: {hold}</p>
      )}

      {editing && (
        <div className="border-hairline mt-3 grid grid-cols-3 gap-2.5 border-t pt-3">
          <RuleSelect
            label="Max at once"
            value={rules.maxConcurrent}
            options={LIMITS.map((n) => [n, `${n} ${pluralize(n, "order")}`])}
            onChange={(maxConcurrent) => onRulesChange({ maxConcurrent })}
          />
          <RuleSelect
            label="From"
            value={rules.startHour}
            options={HOURS.slice(0, 24)
              .filter((hour) => hour < rules.endHour)
              .map((hour) => [hour, hourLabel(hour)])}
            onChange={(startHour) => onRulesChange({ startHour })}
          />
          <RuleSelect
            label="Until"
            value={rules.endHour}
            options={HOURS.slice(1)
              .filter((hour) => hour > rules.startHour)
              .map((hour) => [hour, hourLabel(hour)])}
            onChange={(endHour) => onRulesChange({ endHour })}
          />
        </div>
      )}
    </div>
  );
}

function RuleSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: number;
  options: [number, string][];
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="text-fg-subtle mb-1 block text-[11px] font-bold">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="bg-surface-3 border-hairline text-fg focus:border-primary w-full rounded-lg border-2 px-2 py-1.5 text-[12.5px] font-bold outline-none"
      >
        {options.map(([optionValue, text]) => (
          <option key={optionValue} value={optionValue}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
