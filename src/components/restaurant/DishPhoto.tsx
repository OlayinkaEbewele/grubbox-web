import Image from "next/image";
import { GrubMark } from "@/components/icons";

/**
 * A dish's photo, filling its (relatively positioned) parent.
 *
 * Dishes with no photo of their own get a plain branded tile. That's on
 * purpose: these used to borrow whichever stock photo was nearest, so amala
 * showed pancakes and fried plantain showed spaghetti, which is worse than
 * showing nothing. Give the dish a real photo in the menu data and it appears.
 */
export function DishPhoto({ src, sizes }: { src: string | null | undefined; sizes: string }) {
  if (src) {
    return <Image src={src} alt="" fill sizes={sizes} className="object-cover" />;
  }
  return (
    <span
      aria-hidden="true"
      className="bg-surface-3 text-fg-subtle absolute inset-0 flex items-center justify-center"
    >
      <GrubMark size={22} className="opacity-60" />
    </span>
  );
}
