import { Illustration, StorysetCredit, type IllustrationName } from "@/components/ui/Illustration";
import { cn } from "@/lib/cn";

interface IllustrationPanelProps {
  illustration: IllustrationName;
  title: string;
  body: string;
  className?: string;
}

/**
 * The art side of a split-screen page: the illustration on its light card,
 * floating in a dark panel with a soft lilac glow, and a line of copy.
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
        "bg-[radial-gradient(120%_80%_at_50%_35%,rgba(201,163,255,0.14),transparent_70%),var(--color-surface-alt)]",
        className,
      )}
    >
      <Illustration
        name={illustration}
        priority
        decorative
        credit={false}
        className="w-full max-w-[400px]"
      />

      <div className="mt-8 max-w-[400px] text-center">
        <p className="font-display text-fg mb-2 text-[22px] leading-snug">{title}</p>
        <p className="text-fg-muted text-[14px] leading-relaxed">{body}</p>
      </div>

      <StorysetCredit className="absolute right-5 bottom-4" />
    </aside>
  );
}
