import { Panel } from "@/components/partner/Panel";
import {
  LAST_WEEK_ORDERS,
  TODAY_INDEX,
  WEEK_DAYS,
  WEEK_ORDERS,
  weekSummary,
} from "@/lib/data/partner";
import { ClockIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

const PLOT_HEIGHT = 180;

/**
 * Orders per day, this week against last. Each day is its own column, so
 * the numbers are real text at full contrast rather than 10px SVG labels,
 * and every column says in words what it shows. Today is drawn hollow and
 * labelled "so far": it's still trading, and a full bar would read as a
 * collapse.
 */
export function WeekChart({ empty = false }: { empty?: boolean }) {
  if (empty) {
    return (
      <Panel className="flex flex-col p-6">
        <h2 className="mb-1 text-sm font-extrabold">Orders this week</h2>
        <p className="text-fg-subtle flex flex-1 items-center justify-center py-10 text-center text-[13px]">
          Your orders per day will chart here, against the week before.
        </p>
      </Panel>
    );
  }
  return <WeekChartFilled />;
}

function WeekChartFilled() {
  const { orders, ordersChange, comparedSpan } = weekSummary();
  const max = Math.max(...WEEK_ORDERS, ...LAST_WEEK_ORDERS);
  const height = (value: number) => Math.round((value / max) * PLOT_HEIGHT);

  return (
    <Panel className="flex flex-col p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="mb-1 text-sm font-extrabold">Orders this week</h2>
          <p className="text-fg-muted text-[12.5px]">
            <span className="text-fg font-extrabold tabular-nums">{orders}</span> so far
            {ordersChange !== null && (
              <>
                {" · "}
                <span
                  className={cn(
                    "font-extrabold",
                    ordersChange >= 0 ? "text-success" : "text-danger",
                  )}
                >
                  {ordersChange >= 0 ? "▲" : "▼"} {Math.abs(ordersChange)}%
                </span>{" "}
                vs {comparedSpan} last week
              </>
            )}
          </p>
        </div>

        <ul className="text-fg-muted flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] font-bold">
          <li className="flex items-center gap-1.5">
            <span className="bg-primary size-2.5 rounded-sm" /> This week
          </li>
          <li className="flex items-center gap-1.5">
            <span className="border-primary size-2.5 rounded-sm border-2 border-dashed" /> Today, so far
          </li>
          <li className="flex items-center gap-1.5">
            <span className="bg-fg-muted h-0.5 w-3 rounded-full" /> Last week
          </li>
        </ul>
      </div>

      <ol className="mb-5 grid grid-cols-7 gap-2" aria-label="Orders per day">
        {WEEK_DAYS.map((day, index) => {
          const value = WEEK_ORDERS[index];
          const last = LAST_WEEK_ORDERS[index];
          const today = index === TODAY_INDEX;
          const description = today
            ? `${day} (today, so far): ${value} orders. Last ${day}: ${last}.`
            : `${day}: ${value} orders. Last ${day}: ${last}.`;

          return (
            <li key={day} title={description} className="flex flex-col items-center">
              <span className="sr-only">{description}</span>
              <span
                aria-hidden="true"
                className={cn(
                  "mb-1.5 text-[12px] font-extrabold tabular-nums",
                  today ? "text-primary" : "text-fg",
                )}
              >
                {value}
              </span>

              <div
                aria-hidden="true"
                className="relative w-full max-w-9"
                style={{ height: PLOT_HEIGHT }}
              >
                <span
                  className={cn(
                    "absolute inset-x-0 bottom-0 rounded-t-md",
                    today
                      ? "border-primary border-2 border-b-0 border-dashed bg-[rgba(201,163,255,0.12)]"
                      : "bg-primary",
                  )}
                  style={{ height: Math.max(3, height(value)) }}
                />
                {/* Last week's level for the same day. */}
                <span
                  className="bg-fg-muted absolute -inset-x-1 h-0.5 rounded-full"
                  style={{ bottom: height(last) }}
                />
              </div>

              <span
                aria-hidden="true"
                className={cn(
                  "border-hairline mt-1.5 w-full border-t pt-1.5 text-center text-[11.5px] font-bold",
                  today ? "text-primary" : "text-fg-muted",
                )}
              >
                {today ? "Today" : day}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Pinned to the foot, so the panel fills the height of the stock list beside it. */}
      <p className="text-primary mt-auto flex items-center gap-2 rounded-xl bg-[rgba(201,163,255,0.1)] px-3.5 py-2.5 text-[12.5px] font-bold">
        <ClockIcon size={14} className="flex-none" />
        Peak traffic expected 1:00 PM – 2:30 PM
      </p>
    </Panel>
  );
}
