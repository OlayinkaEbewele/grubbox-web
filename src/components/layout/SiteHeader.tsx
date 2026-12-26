"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/Logo";
import { DeliveryAddressButton } from "@/components/layout/DeliveryAddressButton";
import { BellIcon, CartIcon, HeartIcon, SearchIcon } from "@/components/icons";
import { NotificationsDialog } from "@/components/notifications/NotificationsDialog";
import { useNotifications } from "@/lib/notifications";
import { useCart } from "@/lib/cart";
import { useAuth } from "@/lib/auth";
import { Avatar } from "@/components/account/Avatar";
import { PartnerAccountLink } from "@/components/partner/PartnerAccountLink";
import { cn } from "@/lib/cn";

const LINKS = [
  { label: "Browse food", href: "/browse" },
  { label: "For restaurants", href: "/partner" },
  { label: "Become a rider", href: "/rider" },
  { label: "Help", href: "/help" },
];

interface SiteHeaderProps {
  /**
   * Seeds the search box. Passed in rather than read from `useSearchParams()`:
   * that hook forces every page carrying this header to client-render up to the
   * nearest Suspense boundary, which on a prerendered route leaves the
   * client-only cart and location state disagreeing with the prerendered HTML.
   */
  initialQuery?: string;
  /** Sticks the header to the top — used where the page scrolls a long way. */
  sticky?: boolean;
  /**
   * Hides the header search. The landing page carries a much larger search in
   * its hero, and two search boxes on one screen is one too many.
   */
  showSearch?: boolean;
  /**
   * `app` leads with the delivery address — the thing that actually changes
   * what you can order. `marketing` leads with the section links instead.
   */
  variant?: "app" | "marketing";
}

/** The one header every customer-facing page uses. */
export function SiteHeader({
  initialQuery = "",
  sticky = false,
  showSearch = true,
  variant = "marketing",
}: SiteHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState(initialQuery);
  const { count, hydrated } = useCart();
  const { session, hydrated: authHydrated, openAuth } = useAuth();
  const { unreadCount } = useNotifications();
  // The restaurant pages: here the account slot is the kitchen's, not a diner's.
  const onPartnerPages = pathname === "/partner" || pathname.startsWith("/partner/");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  // Phones get a search icon instead of an inline box: squeezed between the
  // logo and four icon buttons the box shrank to a 40px circle and still
  // pushed the header past the screen edge. The icon opens a full-width row.
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = query.trim();
    setMobileSearchOpen(false);
    router.push(
      trimmed ? `/browse?q=${encodeURIComponent(trimmed)}` : "/browse",
    );
  }

  function searchForm(className: string, autoFocus = false) {
    return (
      <form
        onSubmit={onSubmit}
        role="search"
        className={cn(
          "border-hairline bg-surface min-w-0 items-center gap-2.5 rounded-full border-2 px-4 py-2.5",
          className,
        )}
      >
        <SearchIcon size={16} className="text-fg-subtle flex-none" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setMobileSearchOpen(false);
          }}
          autoFocus={autoFocus}
          placeholder="Search food or restaurants"
          aria-label="Search food or restaurants"
          className="text-fg placeholder:text-fg-subtle w-full min-w-0 bg-transparent text-sm outline-none"
        />
      </form>
    );
  }

  return (
    <header
      className={cn(
        "bg-canvas w-full",
        sticky && "border-hairline sticky top-0 z-40 border-b",
      )}
    >
      <nav className="shell max-w-page flex h-[var(--header-h)] items-center gap-4">
        <Logo compact className="flex-none" />

        {variant === "app" ? (
          <div className="hidden sm:block">
            <DeliveryAddressButton />
          </div>
        ) : (
          <div className="hidden items-center gap-7 xl:flex">
            {LINKS.map((link) => {
              const active =
                link.href === pathname || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.label}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "text-sm whitespace-nowrap transition-colors duration-150",
                    active
                      ? "text-primary font-extrabold"
                      : "text-fg-muted hover:text-primary font-bold",
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>
        )}

        {showSearch ? (
          <>
            {searchForm("mx-auto hidden flex-1 sm:flex md:max-w-[420px]")}
            <span className="flex-1 sm:hidden" />
          </>
        ) : (
          <span className="flex-1" />
        )}

        <div className="flex flex-none items-center gap-2 sm:gap-2.5">
          {showSearch && (
            <button
              type="button"
              onClick={() => setMobileSearchOpen((open) => !open)}
              aria-label="Search food or restaurants"
              aria-expanded={mobileSearchOpen}
              aria-controls="mobile-search"
              className={cn(
                "flex size-9.5 items-center justify-center rounded-full transition-transform duration-150 ease-[var(--ease-out-strong)] active:scale-95 sm:hidden",
                mobileSearchOpen
                  ? "bg-primary text-canvas"
                  : "bg-surface-alt text-primary",
              )}
            >
              <SearchIcon size={18} />
            </button>
          )}

          {/* Notifications belong to an account, so the bell only appears
              once there's a session to attach them to. */}
          {session && (
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label={
                unreadCount > 0
                  ? `Notifications, ${unreadCount} unread`
                  : "Notifications"
              }
              className="bg-surface-alt text-primary relative flex size-9.5 items-center justify-center rounded-full transition-transform duration-150 ease-[var(--ease-out-strong)] active:scale-95"
            >
              <BellIcon size={18} />
              {unreadCount > 0 && (
                <span className="bg-primary text-canvas absolute -top-0.5 -right-0.5 flex size-4.5 items-center justify-center rounded-full text-[10px] font-extrabold tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          )}

          <Link
            href="/favourites"
            title="Favourites"
            aria-label="Favourites"
            className="bg-surface-alt text-primary flex size-9.5 items-center justify-center rounded-full transition-transform duration-150 ease-[var(--ease-out-strong)] active:scale-95"
          >
            <HeartIcon size={18} />
          </Link>

          <Link
            href="/checkout"
            className="bg-surface-alt text-primary relative flex size-9.5 items-center justify-center rounded-full transition-transform duration-150 ease-[var(--ease-out-strong)] active:scale-95"
            aria-label={
              hydrated && count > 0
                ? `Cart, ${count} ${count === 1 ? "item" : "items"}`
                : "Cart, empty"
            }
          >
            <CartIcon />
            {hydrated && count > 0 && (
              <span className="bg-primary text-canvas absolute -top-0.5 -right-0.5 flex size-4.5 items-center justify-center rounded-full text-[10px] font-extrabold tabular-nums">
                {count}
              </span>
            )}
          </Link>

          {/* Held blank until the persisted session is readable, so the
              header doesn't flash "Sign in" at someone who already is. */}
          {onPartnerPages ? (
            pathname !== "/partner/signin" && <PartnerAccountLink />
          ) : !authHydrated ? (
            <span className="size-9.5" />
          ) : session ? (
            <Link
              href="/profile"
              title={`Your profile — ${session.name}`}
              aria-label={`Your profile, signed in as ${session.name}`}
              className="flex size-9.5 items-center justify-center rounded-full transition-transform duration-150 ease-[var(--ease-out-strong)] active:scale-95"
            >
              <Avatar
                avatar={session.avatar}
                initial={session.initial}
                className="size-9.5"
                textClassName="text-sm"
              />
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => openAuth("login")}
              className="press bg-primary text-canvas rounded-full px-4.5 py-2.25 text-[13px] font-extrabold whitespace-nowrap shadow-[0_4px_0_var(--color-primary-deep)] hover:shadow-[0_2px_0_var(--color-primary-deep)]"
            >
              Sign in
            </button>
          )}
        </div>
      </nav>

      {showSearch && mobileSearchOpen && (
        <div id="mobile-search" className="shell pb-3 sm:hidden">
          {searchForm("flex w-full", true)}
        </div>
      )}

      <NotificationsDialog
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
      />
    </header>
  );
}
