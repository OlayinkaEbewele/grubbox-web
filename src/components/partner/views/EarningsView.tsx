"use client";

import { Panel } from "@/components/partner/Panel";
import { ButtonLink } from "@/components/ui/Button";
import { BudgetDonut } from "@/components/charts/BudgetDonut";
import {
  COMMISSION_RATE,
  KITCHEN_BUDGET,
  MONTH_EARNINGS,
  PARTNER_PROFILE,
  PAYOUTS,
} from "@/lib/data/partner";
import { formatNaira, formatNairaCompact } from "@/lib/format";
import { cn } from "@/lib/cn";

const commission = `${Math.round(COMMISSION_RATE * 100)}%`;

interface EarningsViewProps {
  /** Signed up here: no sales, payouts or budget yet. */
  fresh: boolean;
  /** Where payouts go, e.g. "GTBank · 0123456789". */
  payoutLabel: string;
}

export function EarningsView({ fresh, payoutLabel }: EarningsViewProps) {
  const maxMonth = Math.max(...MONTH_EARNINGS.map(([, value]) => value));

  return (
    <div>
      <h1 className="font-display mb-1 text-[28px]">Earnings</h1>
      <p className="text-fg-muted mb-5 text-sm">
        Figures here are net: what you keep after Grub Box&rsquo;s {commission} commission.
      </p>

      <div className="mb-6 grid gap-5 md:grid-cols-3">
        <Panel className="p-5.5">
          <h2 className="text-fg-muted mb-2 text-[12.5px] font-bold">Pending payout</h2>
          <p className="text-2xl font-extrabold tabular-nums">
            {formatNaira(fresh ? 0 : PARTNER_PROFILE.availableBalance)}
          </p>
          <p className="text-fg-subtle mt-1.5 text-[12.5px] font-semibold">
            {fresh
              ? `Paid on the 1st · ${payoutLabel}`
              : `Paid ${PARTNER_PROFILE.nextPayoutDate} to ${PARTNER_PROFILE.bank}`}
          </p>
        </Panel>

        <Panel className="p-5.5">
          <h2 className="text-fg-muted mb-2 text-[12.5px] font-bold">Net earnings this month</h2>
          <p className="text-2xl font-extrabold tabular-nums">
            {formatNaira(fresh ? 0 : PARTNER_PROFILE.earningsThisMonth)}
          </p>
          <p className="text-fg-subtle mt-1.5 text-[12.5px] font-semibold">
            After {commission} commission, so far
          </p>
        </Panel>

        {!fresh && (
          <Panel className="flex flex-col justify-center p-5.5">
            <ButtonLink href="/partner/dashboard/withdraw" className="w-full">
              Withdraw
            </ButtonLink>
          </Panel>
        )}
      </div>

      {fresh ? (
        <Panel className="text-fg-subtle mb-8 p-10 text-center text-[13.5px]">
          Your monthly earnings and payouts will show here after your first sales.
        </Panel>
      ) : (
        <EarningsHistory maxMonth={maxMonth} />
      )}
    </div>
  );
}

function EarningsHistory({ maxMonth }: { maxMonth: number }) {
  return (
    <>
      <Panel className="mb-8 p-6">
        <h2 className="mb-4.5 text-sm font-extrabold">Monthly earnings</h2>
        <div className="flex h-35 items-end gap-3.5">
          {MONTH_EARNINGS.map(([month, value]) => (
            <div
              key={month}
              className="flex h-full flex-1 flex-col items-center justify-end gap-2"
            >
              <div
                className="bg-primary w-full max-w-9 rounded-t-lg"
                style={{ height: `${Math.round((value / maxMonth) * 100)}%` }}
                role="img"
                aria-label={`${month}: ${value}`}
              />
              <span className="text-fg-subtle text-[11.5px] font-bold">{month}</span>
            </div>
          ))}
        </div>
      </Panel>

      <BudgetSection />

      <h2 className="mb-4 text-[17px] font-extrabold">Payout history</h2>
      <Panel className="overflow-hidden">
        <ul>
          {PAYOUTS.map((payout) => (
            <li
              key={payout.date}
              className="flex items-center justify-between gap-4 border-b border-white/6 px-5.5 py-4 last:border-b-0"
            >
              <div>
                <p className="text-[14.5px] font-bold">{payout.date}</p>
                <p className="text-fg-subtle mt-0.5 text-[12.5px]">{payout.bank}</p>
              </div>
              <span className="text-sm font-bold tabular-nums">
                {formatNaira(payout.amount)}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

/**
 * Where the month's money is planned to go, and where it has gone. The donut
 * shows the plan; the list beside it holds each line against what's been
 * spent. Moved here from the overview, which is for running service.
 */
function BudgetSection() {
  const budget = KITCHEN_BUDGET.reduce((sum, line) => sum + line.amount, 0);
  const spent = KITCHEN_BUDGET.reduce((sum, line) => sum + line.spent, 0);

  return (
    <section className="mb-8">
      <h2 className="mb-1 text-[17px] font-extrabold">August budget</h2>
      <p className="text-fg-muted mb-4 text-[13px]">
        Running costs planned against spent so far. Tap a slice or a name to see its share.
      </p>

      <Panel className="grid grid-cols-1 items-start gap-6 p-5 lg:grid-cols-[auto_1fr]">
        {/* data-fill="dark": the donut's dark-surface contrast. */}
        <div data-fill="dark" className="mx-auto w-full max-w-[360px]">
          <BudgetDonut
            title="Planned"
            categories={KITCHEN_BUDGET}
            format={formatNairaCompact}
          />
        </div>

        <div>
          <ul className="flex flex-col gap-4">
            {KITCHEN_BUDGET.map((line) => {
              const over = line.spent - line.amount;
              const used = Math.min(1, line.spent / line.amount);
              return (
                <li key={line.name}>
                  <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <span className="flex items-center gap-2 text-[13.5px] font-bold">
                      <span className="size-2.5 rounded-full" style={{ background: line.hue }} />
                      {line.name}
                    </span>
                    <span className="text-fg-muted text-[12.5px] tabular-nums">
                      <span className="text-fg font-bold">{formatNaira(line.spent)}</span> of{" "}
                      {formatNaira(line.amount)}
                    </span>
                  </div>
                  <div
                    role="meter"
                    aria-valuemin={0}
                    aria-valuemax={line.amount}
                    aria-valuenow={line.spent}
                    aria-label={`${line.name}: ${formatNaira(line.spent)} spent of ${formatNaira(line.amount)}`}
                    className="bg-surface-3 h-2 overflow-hidden rounded-full"
                  >
                    <div
                      className={cn("h-full rounded-full", over > 0 && "bg-danger")}
                      style={{
                        width: `${Math.round(used * 100)}%`,
                        background: over > 0 ? undefined : line.hue,
                      }}
                    />
                  </div>
                  <p
                    className={cn(
                      "mt-1 text-[11.5px] font-bold",
                      over > 0 ? "text-danger" : "text-fg-subtle",
                    )}
                  >
                    {over > 0
                      ? `${formatNaira(over)} over budget`
                      : over === 0
                        ? "Fully used"
                        : `${formatNaira(-over)} left`}
                  </p>
                </li>
              );
            })}
          </ul>

          <div className="border-hairline mt-5 flex flex-wrap items-baseline justify-between gap-2 border-t pt-4">
            <span className="text-sm font-extrabold">Total</span>
            <span className="text-fg-muted text-[13px] tabular-nums">
              <span className="text-fg font-extrabold">{formatNaira(spent)}</span> spent of{" "}
              {formatNaira(budget)} ·{" "}
              <span className={spent > budget ? "text-danger font-bold" : "text-success font-bold"}>
                {spent > budget
                  ? `${formatNaira(spent - budget)} over`
                  : `${formatNaira(budget - spent)} left`}
              </span>
            </span>
          </div>
        </div>
      </Panel>
    </section>
  );
}
