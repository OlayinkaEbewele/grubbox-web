"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ChevronLeftIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

/** In the order someone meets them: open the app, sign up, browse, order. */
const SCREENS = [
  { src: "/app-preview/welcome.webp", label: "Welcome", alt: "Grub Box app welcome screen with Log in and Get Started buttons" },
  { src: "/app-preview/sign-up.webp", label: "Sign up", alt: "Grub Box app sign-up form" },
  { src: "/app-preview/home.webp", label: "Home", alt: "Grub Box app home screen with food categories and featured spots" },
  { src: "/app-preview/restaurant.webp", label: "Restaurant", alt: "Grub Box app restaurant page with a grid of dishes" },
  { src: "/app-preview/checkout.webp", label: "Checkout", alt: "Grub Box app checkout with the order and drink recommendations" },
] as const;

const INTERVAL_MS = 4000;

/**
 * A slideshow of the mobile app's screens for the landing page.
 *
 * Advances on its own, but pauses while the pointer or keyboard focus is on
 * it, while the tab is hidden, and never autoplays for people who've asked
 * for reduced motion. Prev/next and the dots work either way.
 */
export function AppPreviewSlideshow() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      setIndex((current) => (current + 1) % SCREENS.length);
    }, INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [paused]);

  const go = (next: number) =>
    setIndex((next + SCREENS.length) % SCREENS.length);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Screens from the Grub Box app"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
      className="flex flex-col items-center gap-4"
    >
      {/* The screens carry their own rounded phone corners, so no bezel. */}
      <div className="relative aspect-[780/1688] w-[230px] drop-shadow-[0_24px_40px_rgba(0,0,0,0.55)]">
        {SCREENS.map((screen, i) => {
          const active = i === index;
          return (
            <div
              key={screen.src}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${SCREENS.length}: ${screen.label}`}
              aria-hidden={!active}
              className={cn(
                "absolute inset-0 transition-[opacity,transform] duration-500 ease-[var(--ease-out-strong)] motion-reduce:transition-none",
                active ? "scale-100 opacity-100" : "pointer-events-none scale-[0.97] opacity-0",
              )}
            >
              <Image
                src={screen.src}
                alt={screen.alt}
                fill
                sizes="230px"
                priority={i === 0}
                className="object-contain"
              />
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => go(index - 1)}
          aria-label="Previous screen"
          className="bg-surface-2 text-fg hover:text-primary flex size-8 items-center justify-center rounded-full transition-colors"
        >
          <ChevronLeftIcon size={14} />
        </button>

        <div className="flex items-center gap-1.5">
          {SCREENS.map((screen, i) => (
            <button
              key={screen.src}
              type="button"
              onClick={() => go(i)}
              aria-label={`Show the ${screen.label} screen`}
              aria-current={i === index ? "true" : undefined}
              className="flex h-6 items-center"
            >
              <span
                className={cn(
                  "block h-1.5 rounded-full transition-[width,background-color] duration-300",
                  i === index ? "bg-primary w-5" : "bg-hairline hover:bg-fg-subtle w-1.5",
                )}
              />
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => go(index + 1)}
          aria-label="Next screen"
          className="bg-surface-2 text-fg hover:text-primary flex size-8 items-center justify-center rounded-full transition-colors"
        >
          <ChevronLeftIcon size={14} className="rotate-180" />
        </button>
      </div>

      {/* Announced only while someone is using the controls (which pauses
          autoplay); announcing every automatic change would be noise. */}
      <p
        aria-live={paused ? "polite" : "off"}
        className="text-fg-muted -mt-1 text-[13px] font-bold"
      >
        {SCREENS[index].label}
      </p>
    </section>
  );
}
