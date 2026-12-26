import { Illustration } from "@/components/ui/Illustration";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { AppFooter } from "@/components/layout/SiteFooter";
import { ButtonLink } from "@/components/ui/Button";

export const metadata = {
  title: "Page not found · Grub Box",
};

export default function NotFound() {
  return (
    <>
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-focus flex-1 flex-col items-center justify-center px-6 pt-page-top pb-page-bottom text-center">
        <Illustration name="lostInSpace" priority className="mb-4 w-full max-w-[440px]" />

        <h1 className="font-display mb-3 text-[clamp(1.75rem,5vw,2.125rem)]">
          This page wandered off the delivery route
        </h1>
        <p className="text-fg-subtle mb-8 text-[15px] leading-relaxed">
          We couldn&rsquo;t find the page you&rsquo;re looking for. It might have been
          moved, or the link may be off by a digit.
        </p>

        <div className="flex flex-wrap justify-center gap-3.5">
          <ButtonLink href="/" size="lg">
            Take me home
          </ButtonLink>
          <ButtonLink href="/browse" variant="outline" size="lg">
            Browse food
          </ButtonLink>
        </div>
      </main>

      <AppFooter />
    </>
  );
}
