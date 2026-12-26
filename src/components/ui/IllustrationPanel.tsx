import { Illustration, StorysetCredit, type IllustrationName } from "@/components/ui/Illustration";
import { cn } from "@/lib/cn";

interface IllustrationPanelProps {
  illustration: IllustrationName;
  title: string;
  body: string;
  className?: string;
}

/**
 * The art side of a split-screen page: the illustration straight on the
 * page over a faint lilac glow, and a line of copy.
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
        "relative flex flex-col items-center justify-center px-4 py-10",
        // No fill or frame: the art sits on the page itself, over a faint glow.
        "bg-[radial-gradient(60%_45%_at_50%_40%,rgba(201,163,255,0.10),transparent_70%)]",
        className,
      )}
    >
      <Illustration
        name={illustration}
        priority
        decorative
        credit={false}
        className="w-full max-w-[560px]"
      />

      <div className="mt-4 max-w-[420px] text-center">
        <p className="font-display text-fg mb-2 text-[22px] leading-snug">{title}</p>
        <p className="text-fg-muted text-[14px] leading-relaxed">{body}</p>
      </div>

      <StorysetCredit className="absolute right-5 bottom-4" />
    </aside>
  );
}
