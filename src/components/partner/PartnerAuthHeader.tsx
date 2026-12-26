import Link from "next/link";
import { Logo } from "@/components/Logo";

interface PartnerAuthHeaderProps {
  /** The other way in: sign-in links to sign-up, and sign-up back to sign-in. */
  action: "signup" | "signin";
}

const ACTIONS = {
  signup: { label: "Sign up your restaurant", href: "/partner/apply" },
  signin: { label: "Partner sign in", href: "/partner/signin" },
} as const;

/**
 * The header for the restaurant sign-in and sign-up screens. The customer
 * header's favourites, cart and diner sign-in mean nothing to a kitchen, so
 * this keeps only the logo, help, and the other way in.
 */
export function PartnerAuthHeader({ action }: PartnerAuthHeaderProps) {
  const { label, href } = ACTIONS[action];

  return (
    <header className="bg-canvas relative z-20 w-full">
      <nav
        aria-label="Partner"
        className="shell max-w-page flex h-[var(--header-h)] items-center gap-4"
      >
        <Logo compact className="flex-none" />
        <span className="flex-1" />
        <Link
          href="/help"
          className="text-fg-muted hover:text-fg focus-visible:text-fg rounded-full px-3 py-2 text-sm font-bold transition-colors"
        >
          Help
        </Link>
        <Link
          href={href}
          className="border-hairline text-fg hover:border-primary focus-visible:border-primary rounded-full border-2 px-4 py-2 text-[13px] font-extrabold whitespace-nowrap transition-colors"
        >
          {label}
        </Link>
      </nav>
    </header>
  );
}
