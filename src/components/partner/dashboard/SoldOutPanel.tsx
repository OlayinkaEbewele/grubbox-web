"use client";

import { useId, useState } from "react";
import { Panel } from "@/components/partner/Panel";
import { Toggle } from "@/components/ui/Toggle";
import { SearchIcon } from "@/components/icons";
import { MENU_SECTIONS, type PartnerMenuItem } from "@/lib/data/partner";
import { cn } from "@/lib/cn";

interface SoldOutPanelProps {
  menu: PartnerMenuItem[];
  onAvailabilityChange: (id: string, available: boolean) => void;
  onOpenMenu: () => void;
}

/**
 * Every dish, searchable, with one switch each: on means sold out today.
 * It reads and writes the menu itself, so this panel, the stock KPI and the
 * Menu screen always agree. It used to show a fixed four.
 */
export function SoldOutPanel({ menu, onAvailabilityChange, onOpenMenu }: SoldOutPanelProps) {
  const [query, setQuery] = useState("");
  const [section, setSection] = useState<string | null>(null);
  const searchId = useId();

  if (menu.length === 0) {
    return (
      <Panel className="flex flex-col p-6">
        <h2 className="mb-1 text-sm font-extrabold">Sold out today</h2>
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
          <p className="text-fg-subtle mb-4 max-w-64 text-[13px] leading-relaxed">
            No dishes yet. Once your menu is up, you can mark dishes sold out
            here in one tap.
          </p>
          <button
            type="button"
            onClick={onOpenMenu}
            className="bg-surface-3 border-hairline text-fg rounded-full border-2 px-4 py-2 text-[12.5px] font-extrabold transition-transform duration-150 ease-[var(--ease-out-strong)] active:scale-97"
          >
            Add your dishes
          </button>
        </div>
      </Panel>
    );
  }

  const sections = MENU_SECTIONS.filter((name) => menu.some((item) => item.section === name));
  const needle = query.trim().toLowerCase();
  const shown = menu.filter(
    (item) =>
      (section === null || item.section === section) &&
      (needle === "" || item.name.toLowerCase().includes(needle)),
  );
  const soldOut = menu.filter((item) => !item.available).length;

  return (
    <Panel className="flex flex-col p-6">
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-extrabold">Sold out today</h2>
        <span
          className={cn(
            "text-[12.5px] font-extrabold tabular-nums",
            soldOut > 0 ? "text-danger" : "text-success",
          )}
        >
          {soldOut === 0 ? "Everything on sale" : `${soldOut} of ${menu.length} sold out`}
        </span>
      </div>
      <p className="text-fg-subtle mb-4 text-xs">
        Switch a dish on to stop customers ordering it. Switch it off when it&rsquo;s back.
      </p>

      <label htmlFor={searchId} className="sr-only">
        Search dishes
      </label>
      <div className="relative mb-3">
        <SearchIcon
          size={15}
          className="text-fg-subtle pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
        />
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search dishes"
          className="bg-surface-3 border-hairline text-fg placeholder:text-fg-subtle focus:border-primary w-full rounded-xl border-2 py-2 pr-3 pl-9 text-[13px] outline-none"
        />
      </div>

      <div className="rail-clean mb-3 flex gap-1.5 overflow-x-auto" role="group" aria-label="Filter by section">
        {[null, ...sections].map((name) => (
          <button
            key={name ?? "all"}
            type="button"
            aria-pressed={section === name}
            onClick={() => setSection(name)}
            className={cn(
              "flex-none rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors",
              section === name
                ? "bg-primary text-canvas"
                : "bg-surface-3 text-fg-muted hover:text-fg",
            )}
          >
            {name ?? "All"}
          </button>
        ))}
      </div>

      {/* Scrolls past a handful, so a 40-dish menu doesn't push the page. */}
      <ul className="rail -mr-2 flex max-h-72 flex-col gap-2 overflow-y-auto pr-2">
        {shown.map((item) => (
          <li
            key={item.id}
            className="bg-surface-3 flex items-center justify-between gap-3 rounded-xl p-3 px-3.5"
          >
            <span className="min-w-0">
              <span
                className={cn(
                  "block truncate text-[13.5px] font-bold",
                  item.available ? "text-fg" : "text-fg-subtle line-through",
                )}
              >
                {item.name}
              </span>
              <span
                className={cn(
                  "block text-[11.5px] font-bold",
                  item.available ? "text-fg-subtle" : "text-danger",
                )}
              >
                {item.section} · {item.available ? "On sale" : "Sold out today"}
              </span>
            </span>
            <Toggle
              checked={!item.available}
              onChange={(soldOutNow) => onAvailabilityChange(item.id, !soldOutNow)}
              label={`${item.name} sold out today`}
              size="sm"
              tone="danger"
            />
          </li>
        ))}
        {shown.length === 0 && (
          <li className="text-fg-subtle py-6 text-center text-[13px]">
            No dishes match &ldquo;{query}&rdquo;.
          </li>
        )}
      </ul>
    </Panel>
  );
}
