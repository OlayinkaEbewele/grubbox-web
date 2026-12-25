import { AppleIcon, PlayStoreIcon } from "@/components/icons";
import { APP_LINKS } from "@/lib/links";
import { cn } from "@/lib/cn";

const STORES = [
  { href: APP_LINKS.ios, kicker: "Download on the", name: "App Store", Icon: AppleIcon },
  { href: APP_LINKS.android, kicker: "Get it on", name: "Google Play", Icon: PlayStoreIcon },
] as const;

/**
 * The two store badges. Shared because they appear on the customer landing
 * page and twice on the rider page.
 *
 * A store with no listing yet shows as a muted "Coming soon" badge that isn't
 * a link. These used to link to /app/ios and /app/android, which 404'd.
 */
export function AppStoreButtons({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-3.5", className)}>
      {STORES.map(({ href, kicker, name, Icon }) => {
        const body = (
          <>
            <Icon />
            <span>
              <span className="text-fg-subtle block text-[9px] leading-none">
                {href ? kicker : "Coming soon to"}
              </span>
              <span className="block text-[15px] leading-snug font-bold">{name}</span>
            </span>
          </>
        );

        return href ? (
          <a
            key={name}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="press bg-surface-2 flex items-center gap-2.5 rounded-2xl border-2 border-[var(--color-fg)] px-5.5 py-3 text-white shadow-[0_5px_0_#000] hover:shadow-[0_3px_0_#000]"
          >
            {body}
          </a>
        ) : (
          <span
            key={name}
            className="bg-surface-2 border-hairline text-fg-muted flex cursor-default items-center gap-2.5 rounded-2xl border-2 border-dashed px-5.5 py-3"
          >
            {body}
          </span>
        );
      })}
    </div>
  );
}
