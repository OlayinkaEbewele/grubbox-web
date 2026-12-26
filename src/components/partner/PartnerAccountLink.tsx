"use client";

import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { useOptionalPartnerAuth } from "@/lib/partner";
import { cn } from "@/lib/cn";

interface PartnerAccountLinkProps {
  /** `header` sits in the site header; `hero` sits beside the sign-up button. */
  variant?: "header" | "hero";
  className?: string;
}

/**
 * The way back in for a restaurant that already has an account. Until this
 * existed, partner sign-in was only reachable by signing up first or typing
 * the dashboard URL. Signed-in kitchens get a link straight to the dashboard.
 *
 * Safe outside the `/partner` layout too: a mistyped `/partner/...` address
 * renders the 404 page without the partner session, and this falls back to
 * plain "Partner sign in" there rather than crashing the page.
 */
export function PartnerAccountLink({ variant = "header", className }: PartnerAccountLinkProps) {
  const auth = useOptionalPartnerAuth();
  const signedIn = auth !== null && auth.hydrated && auth.session !== null;
  const href = signedIn ? "/partner/dashboard" : "/partner/signin";
  const label = signedIn ? "Your dashboard" : "Partner sign in";

  if (variant === "hero") {
    return (
      <ButtonLink href={href} variant="outline" size="lg" className={className}>
        {label}
      </ButtonLink>
    );
  }

  return (
    <Link
      href={href}
      className={cn(
        "press bg-primary text-canvas rounded-full px-4.5 py-2.25 text-[13px] font-extrabold whitespace-nowrap shadow-[0_4px_0_var(--color-primary-deep)] hover:shadow-[0_2px_0_var(--color-primary-deep)]",
        className,
      )}
    >
      {label}
    </Link>
  );
}
