"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, SelectField } from "@/components/ui/Field";
import { CheckIcon } from "@/components/icons";
import { usePartnerAuth } from "@/lib/partner";

const CITIES = ["Lagos", "Abuja", "Port Harcourt"];
const MIN_PASSWORD = 8;

/**
 * Restaurant sign-up. Creates the account and signs it in on the spot:
 * there's no "we'll get back to you" wait. Verification happens on the
 * dashboard, where the owner can see what's left and finish it themselves.
 */
export function PartnerApplicationForm() {
  const { signUp } = usePartnerAuth();
  const [restaurantName, setRestaurantName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [created, setCreated] = useState(false);
  const [emailTaken, setEmailTaken] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  if (created) {
    return (
      <div className="mx-auto flex w-full max-w-focus flex-1 flex-col items-center justify-center px-6 py-section text-center">
        <span className="pop-in text-success mb-6 flex size-22 items-center justify-center rounded-full bg-[rgba(74,222,128,0.15)]">
          <CheckIcon size={40} />
        </span>
        <h1 className="font-display mb-3 text-[28px]">{restaurantName} is on Grub Box</h1>
        <p className="text-fg-subtle mb-7 text-[15px] leading-relaxed">
          Your restaurant account is ready, {ownerName.split(" ")[0]}. Verify your
          business on the dashboard and add your dishes, and you can start taking
          orders.
        </p>
        <ButtonLink href="/partner/dashboard" size="lg">
          Go to dashboard
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className="w-full max-w-focus px-6 pt-4 pb-page-bottom">
      <h1 className="font-display mb-2 text-[32px]">Sign up your restaurant</h1>
      <p className="text-fg-subtle mb-8 text-[15px]">
        Create your restaurant account in a couple of minutes. Already a partner?{" "}
        <Link href="/partner/signin" className="text-primary hover:text-primary-light font-bold">
          Sign in
        </Link>
      </p>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const password = String(data.get("password") ?? "");
          if (password.length < MIN_PASSWORD) {
            setPasswordError(`Use at least ${MIN_PASSWORD} characters.`);
            return;
          }
          setPasswordError(null);

          const result = signUp({
            restaurantName,
            ownerName,
            email: String(data.get("email") ?? ""),
            phone: String(data.get("phone") ?? ""),
            city: String(data.get("city") ?? CITIES[0]),
            cuisine: String(data.get("cuisine") ?? ""),
          });
          if (!result.ok) {
            setEmailTaken(true);
            return;
          }
          setCreated(true);
        }}
        className="flex flex-col gap-4.5"
      >
        <Field
          label="Restaurant name"
          name="restaurantName"
          required
          placeholder="Mama Cass Kitchen"
          value={restaurantName}
          onChange={(event) => setRestaurantName(event.target.value)}
        />

        <Field
          label="Owner / contact name"
          name="ownerName"
          required
          placeholder="Adaeze Okafor"
          value={ownerName}
          onChange={(event) => setOwnerName(event.target.value)}
        />

        <div className="flex flex-wrap gap-3.5">
          <Field
            label="Phone number"
            name="phone"
            type="tel"
            required
            placeholder="080 1234 5678"
            className="min-w-50 flex-1"
          />
          <Field
            label="Email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@email.com"
            className="min-w-50 flex-1"
            onChange={() => setEmailTaken(false)}
          />
        </div>
        {emailTaken && (
          <p role="alert" className="text-danger -mt-2 text-[12.5px] font-semibold">
            That email already has a restaurant account.{" "}
            <Link href="/partner/signin" className="underline">
              Sign in instead
            </Link>
          </p>
        )}

        <Field
          label="Password"
          name="password"
          type="password"
          required
          autoComplete="new-password"
          placeholder={`At least ${MIN_PASSWORD} characters`}
        />
        {passwordError && (
          <p role="alert" className="text-danger -mt-2 text-[12.5px] font-semibold">
            {passwordError}
          </p>
        )}

        <SelectField
          label="City"
          name="city"
          required
          defaultValue={CITIES[0]}
          options={CITIES}
        />

        <Field
          label="Cuisine type"
          name="cuisine"
          placeholder="e.g. Nigerian, Grills, Pizza"
        />

        <Button type="submit" size="lg" className="mt-1.5 w-full">
          Create restaurant account
        </Button>

        <p className="text-fg-subtle text-center text-[12.5px]">
          Next, you&rsquo;ll verify your business and add payout details from your
          dashboard.
        </p>
      </form>
    </div>
  );
}
