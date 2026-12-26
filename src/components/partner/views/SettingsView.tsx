"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { PARTNER_PROFILE } from "@/lib/data/partner";
import { formatNaira } from "@/lib/format";
import {
  MAX_MINIMUM_ORDER,
  useRestaurantSettings,
} from "@/lib/restaurant-settings";
import type { Restaurant } from "@/lib/types";

interface SettingsViewProps {
  listing: Pick<Restaurant, "slug" | "minimumOrder">;
  restaurantName: string;
  address: string;
  /** Empty when no payout account has been added yet. */
  payoutLabel: string;
}

/** "₦2,000", "2000" or "2,000" → 2000. Null when it isn't a whole amount. */
function parseNaira(input: string): number | null {
  const digits = input.replace(/[₦,\s]/g, "");
  return /^\d+$/.test(digits) ? Number(digits) : null;
}

export function SettingsView({
  listing,
  restaurantName,
  address,
  payoutLabel,
}: SettingsViewProps) {
  const [saved, setSaved] = useState(false);
  const { minimumOrder, setMinimumOrder } = useRestaurantSettings(listing);
  const [minimumInput, setMinimumInput] = useState(String(minimumOrder));
  const [minimumError, setMinimumError] = useState<string | null>(null);
  const minimumHelpId = useId();
  const minimumErrorId = useId();

  function save() {
    const value = parseNaira(minimumInput);
    if (value === null) {
      setMinimumError("Enter a whole naira amount, like 2000. Use 0 for no minimum.");
      return false;
    }
    if (value > MAX_MINIMUM_ORDER) {
      setMinimumError(`That's above the ${formatNaira(MAX_MINIMUM_ORDER)} limit.`);
      return false;
    }
    setMinimumError(null);
    setMinimumOrder(value);
    setMinimumInput(String(value));
    return true;
  }

  return (
    <div className="max-w-[520px]">
      <h1 className="font-display mb-5 text-[28px]">Settings</h1>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          setSaved(save());
        }}
        className="flex flex-col gap-4"
      >
        <Field
          label="Restaurant name"
          name="name"
          defaultValue={restaurantName}
        />
        <Field
          label="Address"
          name="address"
          defaultValue={address}
        />

        <div className="flex gap-3.5">
          <Field
            label="Opens"
            name="opens"
            defaultValue={PARTNER_PROFILE.opens}
            className="flex-1"
          />
          <Field
            label="Closes"
            name="closes"
            defaultValue={PARTNER_PROFILE.closes}
            className="flex-1"
          />
        </div>

        <label>
          <span className="text-fg-muted mb-1.5 block text-[13px] font-bold">
            Minimum order
          </span>
          <span className="relative block">
            <span
              aria-hidden="true"
              className="text-fg-subtle pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-sm font-bold"
            >
              ₦
            </span>
            <input
              name="minimumOrder"
              inputMode="numeric"
              autoComplete="off"
              value={minimumInput}
              onChange={(event) => {
                setMinimumInput(event.target.value);
                setSaved(false);
              }}
              aria-invalid={minimumError ? true : undefined}
              aria-describedby={minimumError ? minimumErrorId : minimumHelpId}
              className={
                "bg-surface-3 text-fg w-full rounded-[14px] border-2 py-3.25 pr-4 pl-8.5 text-sm tabular-nums outline-none transition-colors duration-150 " +
                (minimumError
                  ? "border-danger"
                  : "border-hairline focus:border-primary")
              }
            />
          </span>
          {minimumError ? (
            <span id={minimumErrorId} className="text-danger mt-1.5 block text-[12.5px] font-semibold">
              {minimumError}
            </span>
          ) : (
            <span id={minimumHelpId} className="text-fg-subtle mt-1.5 block text-[12.5px]">
              Customers can&rsquo;t check out until their food comes to this
              much, before fees and discounts. Use 0 for no minimum.
            </span>
          )}
        </label>

        <Field
          label="Payout bank account"
          name="bank"
          defaultValue={payoutLabel}
          placeholder="Added during verification"
        />

        <div className="mt-1.5 flex items-center gap-4">
          <Button type="submit" className="self-start">
            Save changes
          </Button>
          {/* Announced politely so the confirmation isn't purely visual. */}
          <p aria-live="polite" className="text-success text-[13px] font-bold">
            {saved ? "Changes saved" : ""}
          </p>
        </div>
      </form>
    </div>
  );
}

interface FieldProps extends React.ComponentProps<"input"> {
  label: string;
  className?: string;
}

function Field({ label, className, ...props }: FieldProps) {
  return (
    <label className={className}>
      <span className="text-fg-muted mb-1.5 block text-[13px] font-bold">
        {label}
      </span>
      <input
        type="text"
        className="border-hairline bg-surface-3 text-fg focus:border-primary w-full rounded-[14px] border-2 px-4 py-3.25 text-sm outline-none transition-colors duration-150"
        {...props}
      />
    </label>
  );
}
