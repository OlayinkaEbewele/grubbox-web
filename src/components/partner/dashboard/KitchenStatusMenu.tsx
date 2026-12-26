"use client";

import { useState } from "react";
import { ChevronDownIcon } from "@/components/icons";
import { KITCHEN_STATUS, type KitchenStatus } from "@/lib/data/partner";
import { PAUSE_OPTIONS } from "@/lib/partner";
import { formatClock } from "@/lib/format";
import { cn } from "@/lib/cn";

interface KitchenStatusMenuProps {
  status: KitchenStatus;
  /** When a pause ends; null when not paused. */
  pausedUntil: number | null;
  now: number;
  onStatusChange: (status: KitchenStatus) => void;
  onPause: (minutes: number) => void;
}

/**
 * Open / Busy / Paused, with the pause length picked up front. A pause
 * always has an end, so a kitchen can't be left switched off by accident.
 */
export function KitchenStatusMenu({
  status,
  pausedUntil,
  now,
  onStatusChange,
  onPause,
}: KitchenStatusMenuProps) {
  const [open, setOpen] = useState(false);
  const current = KITCHEN_STATUS[status];
  const minutesLeft =
    pausedUntil != null ? Math.max(1, Math.round((pausedUntil - now) / 60_000)) : null;

  const label =
    status === "paused" && pausedUntil != null
      ? `Paused · reopens ${formatClock(new Date(pausedUntil))} (${minutesLeft} min)`
      : current.label;

  const close = () => setOpen(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={cn(
          "flex items-center gap-2.5 rounded-full px-4 py-2.25 text-[13px] font-extrabold",
          current.tone,
        )}
      >
        <span className={cn("size-2 rounded-full", current.dot)} />
        {label}
        <ChevronDownIcon />
      </button>

      {open && (
        <>
          {/* Click-away catcher. Sits under the menu, over everything else. */}
          <div className="fixed inset-0 z-10" onClick={close} aria-hidden="true" />
          <div
            role="menu"
            className="bg-surface border-hairline absolute top-11 right-0 z-20 w-72 rounded-2xl border-2 p-2.5 shadow-[0_12px_28px_rgba(0,0,0,0.4)]"
          >
            {(["open", "busy"] as const).map((key) => (
              <MenuRow
                key={key}
                dot={KITCHEN_STATUS[key].dot}
                title={KITCHEN_STATUS[key].short}
                description={KITCHEN_STATUS[key].description}
                checked={status === key}
                onSelect={() => {
                  onStatusChange(key);
                  close();
                }}
              />
            ))}

            <div className="border-hairline mt-1.5 border-t px-3 pt-3 pb-1.5">
              <p className="text-fg mb-0.5 flex items-center gap-2.5 text-[13.5px] font-extrabold">
                <span className="bg-danger size-2.25 rounded-full" />
                Pause new orders
              </p>
              <p className="text-fg-subtle mb-2.5 pl-4.75 text-xs">
                Orders already in the kitchen carry on. Reopens by itself.
              </p>
              <div className="flex gap-2 pl-4.75">
                {PAUSE_OPTIONS.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onPause(minutes);
                      close();
                    }}
                    className="bg-surface-3 border-hairline hover:border-danger text-fg flex-1 rounded-xl border-2 py-2 text-[12.5px] font-extrabold transition-colors"
                  >
                    {minutes < 60 ? `${minutes} min` : "1 hr"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function MenuRow({
  dot,
  title,
  description,
  checked,
  onSelect,
}: {
  dot: string;
  title: string;
  description: string;
  checked: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={checked}
      onClick={onSelect}
      className={cn(
        "flex w-full items-start gap-2.5 rounded-xl p-3 text-left transition-colors duration-150",
        checked ? "bg-surface-3" : "hover:bg-surface-3",
      )}
    >
      <span className={cn("mt-1 size-2.25 flex-none rounded-full", dot)} />
      <span>
        <span className="text-fg block text-[13.5px] font-extrabold">{title}</span>
        <span className="text-fg-subtle block text-xs">{description}</span>
      </span>
    </button>
  );
}
