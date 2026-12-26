import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { PartnerOrderStatus } from "@/lib/data/partner";

export function Panel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "bg-surface-alt border-hairline rounded-[20px] border-2",
        className,
      )}
    >
      {children}
    </div>
  );
}

interface StatCardProps {
  label: string;
  value: string;
  /**
   * Movement against a stated baseline. `against` is required so a bare
   * "12%" can never appear without saying what it’s 12% more than.
   */
  delta?: { percent: number | null; against: string };
  caption?: ReactNode;
  /** Colours the value: good, warn or bad against its target. */
  tone?: "good" | "warn" | "bad";
  children?: ReactNode;
}

const VALUE_TONES = {
  good: "text-success",
  warn: "text-accent",
  bad: "text-danger",
} as const;

export function StatCard({ label, value, delta, caption, tone, children }: StatCardProps) {
  return (
    <Panel className="flex flex-col p-5.5">
      <h3 className="text-fg-muted mb-2 text-[12.5px] font-bold">{label}</h3>
      <div className="flex flex-1 items-end justify-between gap-2.5">
        <div className="min-w-0">
          <p
            className={cn(
              "text-[26px] leading-tight font-extrabold tabular-nums",
              tone ? VALUE_TONES[tone] : "text-fg",
            )}
          >
            {value}
          </p>
          {delta && delta.percent !== null && (
            <p
              className={cn(
                "mt-1 text-[12.5px] font-bold",
                delta.percent >= 0 ? "text-success" : "text-danger",
              )}
            >
              {delta.percent >= 0 ? "▲" : "▼"} {Math.abs(delta.percent)}%{" "}
              <span className="text-fg-subtle font-semibold">vs {delta.against}</span>
            </p>
          )}
          {caption && (
            <p className="text-fg-subtle mt-1.5 text-[12.5px] leading-snug font-semibold">
              {caption}
            </p>
          )}
        </div>
        {children}
      </div>
    </Panel>
  );
}

const STATUS_TONES: Record<PartnerOrderStatus, { label: string; className: string }> = {
  new: { label: "New", className: "bg-[rgba(201,163,255,0.15)] text-primary" },
  preparing: { label: "Preparing", className: "bg-[rgba(247,200,115,0.15)] text-accent" },
  ready: { label: "Ready for pickup", className: "bg-[rgba(74,222,128,0.15)] text-success" },
  "picked-up": { label: "With courier", className: "bg-[rgba(56,189,248,0.15)] text-[#7dd3fc]" },
  delivered: { label: "Delivered", className: "bg-[rgba(74,222,128,0.15)] text-success" },
  cancelled: { label: "Cancelled", className: "bg-hairline text-fg-subtle" },
};

export function StatusBadge({ status }: { status: PartnerOrderStatus }) {
  const tone = STATUS_TONES[status];
  return (
    <span
      className={cn(
        "flex-none rounded-full px-3.5 py-1.5 text-xs font-extrabold",
        tone.className,
      )}
    >
      {tone.label}
    </span>
  );
}

export { STATUS_TONES };
