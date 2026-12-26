import Image from "next/image";
import { cn } from "@/lib/cn";

export interface Illustration {
  /** Path under /public, e.g. "/illustrations/partner-signin.svg". */
  src: string;
  alt: string;
  /**
   * Shown under the art. Storyset's free licence requires a credit on every
   * page that uses one of its illustrations — leave this set for those.
   */
  credit?: { label: string; href: string };
}

interface IllustrationPanelProps {
  /** Null shows the empty, framed slot the art will fill. */
  illustration: Illustration | null;
  title: string;
  body: string;
  className?: string;
}

/**
 * The art side of a split-screen page. The slot is square because Storyset
 * exports are (500×500 viewBox); a different ratio still fits, letterboxed.
 * Transparent-background art blends straight into the panel's dark tint.
 */
export function IllustrationPanel({
  illustration,
  title,
  body,
  className,
}: IllustrationPanelProps) {
  return (
    <aside
      className={cn(
        "border-hairline relative flex flex-col items-center justify-center overflow-hidden rounded-[28px] border-2 px-10 py-12",
        // A soft lilac glow behind the art, fading into the canvas.
        "bg-[radial-gradient(120%_80%_at_50%_35%,rgba(201,163,255,0.14),transparent_70%),var(--color-surface-alt)]",
        className,
      )}
    >
      <div className="relative aspect-square w-full max-w-[440px]">
        {illustration ? (
          <Image
            src={illustration.src}
            alt={illustration.alt}
            fill
            priority
            unoptimized
            sizes="440px"
            className="object-contain"
          />
        ) : (
          <div
            aria-hidden="true"
            className="text-fg-subtle flex h-full w-full flex-col items-center justify-center gap-3 rounded-[24px] border-2 border-dashed border-white/12 bg-white/[0.02]"
          >
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <circle cx="9" cy="9" r="1.8" />
              <path d="m21 15-4.5-4.5L6 21" />
            </svg>
            <span className="text-[12.5px] font-bold">Illustration · 1:1</span>
          </div>
        )}
      </div>

      <div className="mt-8 max-w-[400px] text-center">
        <p className="font-display text-fg mb-2 text-[22px] leading-snug">{title}</p>
        <p className="text-fg-muted text-[14px] leading-relaxed">{body}</p>
      </div>

      {illustration?.credit && (
        <a
          href={illustration.credit.href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-fg-subtle hover:text-fg-muted absolute right-5 bottom-4 text-[11px] font-semibold transition-colors"
        >
          {illustration.credit.label}
        </a>
      )}
    </aside>
  );
}
