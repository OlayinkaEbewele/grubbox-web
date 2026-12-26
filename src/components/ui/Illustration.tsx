import Image from "next/image";
import { cn } from "@/lib/cn";

/**
 * Storyset illustrations (Cuate style), recoloured to the brand lilac.
 * The animated ones carry their own CSS keyframes, which stop under
 * prefers-reduced-motion.
 */
export const ILLUSTRATIONS = {
  femaleChef: { src: "/illustrations/female-chef.svg", alt: "A chef lifting the lid off a pot in her kitchen" },
  pizzaMaker: { src: "/illustrations/pizza-maker.svg", alt: "A cook tossing pizza dough beside a brick oven" },
  mobileLogin: { src: "/illustrations/mobile-login.svg", alt: "A woman signing in on a giant phone screen" },
  delivery: { src: "/illustrations/delivery.svg", alt: "A rider on a scooter with a delivery box, racing the clock" },
  lostInSpace: { src: "/illustrations/lost-in-space.svg", alt: "An astronaut drifting past a planet between the numbers 4 0 4" },
  orderFood: { src: "/illustrations/order-food.svg", alt: "A woman in an armchair choosing food on her phone" },
  empty: { src: "/illustrations/empty.svg", alt: "A man looking into an empty box" },
  closedStore: { src: "/illustrations/closed-store.svg", alt: "A row of shops with a closed sign in the window" },
  messenger: { src: "/illustrations/messenger.svg", alt: "A courier holding a parcel and a checklist" },
  mailSent: { src: "/illustrations/mail-sent.svg", alt: "A paper plane flying out of an envelope" },
} as const;

export type IllustrationName = keyof typeof ILLUSTRATIONS;

/** The credit Storyset's free licence requires wherever its art appears. */
export function StorysetCredit({ className }: { className?: string }) {
  return (
    <a
      href="https://storyset.com/people"
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "text-fg-subtle hover:text-fg-muted text-[11px] font-semibold transition-colors",
        className,
      )}
    >
      People illustrations by Storyset
    </a>
  );
}

interface IllustrationProps {
  name: IllustrationName;
  /** Sizes the card; the art keeps its square inside. */
  className?: string;
  priority?: boolean;
  /** Decorative where the text beside it already says everything. */
  decorative?: boolean;
  /** Off when the page shows the credit elsewhere (e.g. a panel corner). */
  credit?: boolean;
}

/**
 * The art on an off-white card. The near-black outlines in Storyset's
 * Cuate style vanish on the dark canvas, so the art always sits on light.
 * The card is the site's own text colour (#f5f3f7), so it reads as part of
 * the palette rather than a pasted-in white box.
 */
export function Illustration({
  name,
  className,
  priority = false,
  decorative = false,
  credit = true,
}: IllustrationProps) {
  const art = ILLUSTRATIONS[name];

  return (
    <figure className={cn("flex flex-col items-center gap-2", className)}>
      <div className="bg-fg w-full overflow-hidden rounded-[24px] p-[4%]">
        {/* unoptimized: Next's image pipeline would strip the SVG's own CSS
            keyframes. Served as authored. */}
        <Image
          src={art.src}
          alt={decorative ? "" : art.alt}
          width={500}
          height={500}
          unoptimized
          priority={priority}
          className="h-auto w-full"
        />
      </div>
      {credit && (
        <figcaption>
          <StorysetCredit />
        </figcaption>
      )}
    </figure>
  );
}
