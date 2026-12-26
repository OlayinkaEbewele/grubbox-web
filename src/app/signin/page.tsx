import { SiteHeader } from "@/components/layout/SiteHeader";
import { AuthCard } from "@/components/auth/AuthCard";
import { FoodPattern } from "@/components/marketing/FoodPattern";
import { IllustrationPanel } from "@/components/ui/IllustrationPanel";

export const metadata = {
  title: "Sign in · Grub Box",
};

/** The same split as the partner screens: the form, and the art beside it. */
export default function SignInPage() {
  return (
    <>
      <SiteHeader />

      <main className="shell max-w-page grid flex-1 grid-cols-1 gap-6 pt-4 pb-10 lg:grid-cols-2 lg:gap-10">
        <section className="relative flex items-center justify-center overflow-hidden rounded-[28px] py-10 lg:py-16">
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-25 [mask-image:radial-gradient(ellipse_at_center,transparent_30%,black_85%)]"
          >
            <FoodPattern className="h-full w-full" />
          </div>
          <AuthCard />
        </section>

        <IllustrationPanel
          illustration="mobileLogin"
          title="Your favourite spots, one tap away"
          body="Sign in to reorder in seconds, track your rider live, and keep your saved restaurants."
          className="hidden lg:flex"
        />
      </main>
    </>
  );
}
