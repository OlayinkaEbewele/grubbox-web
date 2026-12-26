import Link from "next/link";
import { GrubMark } from "@/components/icons";
import { SOCIAL_LINKS } from "@/lib/links";

/**
 * Only pages that exist. About, Careers, How it works and Terms used to be
 * listed here too and all 404’d; add them back when the pages are built.
 */
const COLUMNS = [
  {
    title: "Order",
    links: [
      { label: "Browse restaurants", href: "/browse" },
      { label: "Your orders", href: "/orders" },
      { label: "Saved restaurants", href: "/favourites" },
    ],
  },
  {
    title: "Partner",
    links: [
      { label: "For restaurants", href: "/partner" },
      { label: "Partner sign in", href: "/partner/signin" },
      { label: "Become a rider", href: "/rider" },
    ],
  },
  {
    title: "Support",
    links: [
      { label: "Help center", href: "/help" },
      { label: "Live chat", href: "/help/chat" },
      { label: "Contact us", href: "/help#contact" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="bg-surface-2 pt-14 pb-7">
      <div className="border-hairline shell max-w-page flex flex-wrap justify-between gap-12 border-b pb-9">
        <div className="max-w-[280px]">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="bg-primary text-canvas flex size-8 flex-none items-center justify-center rounded-[9px]">
              <GrubMark size={17} />
            </span>
            <span className="font-display text-fg text-xl">Grub Box</span>
          </div>
          <p className="text-fg-faint text-sm leading-relaxed">
            Great food from local restaurants, delivered fast across Lagos &amp; Abuja.
          </p>
        </div>

        <div className="flex flex-wrap gap-16">
          {COLUMNS.map((column) => (
            <div key={column.title}>
              <h2 className="text-fg mb-4 text-[13px] font-bold tracking-wide uppercase">
                {column.title}
              </h2>
              <ul className="flex flex-col gap-3">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-fg-faint hover:text-primary text-sm transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="shell max-w-page flex flex-wrap items-center justify-between gap-3 pt-6">
        <span className="text-fg-subtle text-[13px]">
          © 2026 Grub Box. All rights reserved.
        </span>
        {/* Shown only once real accounts are configured — see lib/links. */}
        {SOCIAL_LINKS.length > 0 && (
          <div className="flex gap-4">
            {SOCIAL_LINKS.map((social) => (
              <a
                key={social.label}
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-fg-faint hover:text-primary text-[13px] transition-colors"
              >
                {social.label}
              </a>
            ))}
          </div>
        )}
      </div>
    </footer>
  );
}

/** One-line footer used on the in-app screens. */
export function AppFooter() {
  return (
    <footer className="bg-surface-2 py-6">
      <div className="shell max-w-page text-fg-subtle text-center text-[13px]">
        © 2026 Grub Box. All rights reserved.
      </div>
    </footer>
  );
}
