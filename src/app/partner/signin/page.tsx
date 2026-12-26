import { PartnerAuthHeader } from "@/components/partner/PartnerAuthHeader";
import { PartnerSignInForm } from "@/components/partner/PartnerSignInForm";
import { IllustrationPanel, type Illustration } from "@/components/partner/IllustrationPanel";
import { FoodPattern } from "@/components/marketing/FoodPattern";

export const metadata = {
  title: "Partner sign in · Grub Box",
};

/**
 * The art for the right-hand panel. Drop the file in /public/illustrations
 * and set it here. Null shows the framed empty slot.
 */
const ILLUSTRATION: Illustration | null = null;

export default function PartnerSignInPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <PartnerAuthHeader action="signup" />

      <main className="shell max-w-page grid flex-1 grid-cols-1 gap-6 pt-4 pb-10 lg:grid-cols-2 lg:gap-10 lg:pb-8">
        {/* Form side. The food pattern sits well back and fades out behind
            the form, so it textures the page without competing with it. */}
        <section className="relative flex items-center justify-center overflow-hidden rounded-[28px] px-2 py-10 sm:px-6 lg:py-16">
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-25 [mask-image:radial-gradient(ellipse_at_center,transparent_30%,black_85%)]"
          >
            <FoodPattern className="h-full w-full" />
          </div>
          <div className="relative z-10 flex w-full justify-center">
            <PartnerSignInForm />
          </div>
        </section>

        {/* Art side. Hidden below lg: on a phone the form is the whole job. */}
        <IllustrationPanel
          illustration={ILLUSTRATION}
          title="Your kitchen, one screen"
          body="Accept orders, mark dishes sold out, and see what you're paid — from the counter or your phone."
          className="hidden lg:flex"
        />
      </main>
    </div>
  );
}
