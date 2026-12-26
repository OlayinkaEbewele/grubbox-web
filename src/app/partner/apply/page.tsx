import { PartnerAuthHeader } from "@/components/partner/PartnerAuthHeader";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { PartnerApplicationForm } from "@/components/partner/PartnerApplicationForm";
import { IllustrationPanel } from "@/components/ui/IllustrationPanel";

export const metadata = {
  title: "Sign up your restaurant · Grub Box",
};

/** The same split as partner sign-in: the form, and the art beside it. */
export default function PartnerSignupPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <PartnerAuthHeader action="signin" />

      <main className="shell max-w-page grid flex-1 grid-cols-1 items-start gap-6 pt-4 pb-10 lg:grid-cols-2 lg:gap-10">
        <div className="flex flex-col items-center">
          <div className="w-full max-w-focus px-6 pt-4">
            <Breadcrumbs
              trail={[
                { label: "Home", href: "/" },
                { label: "For restaurants", href: "/partner" },
                { label: "Sign up" },
              ]}
            />
          </div>
          <PartnerApplicationForm />
        </div>

        {/* Stays in view while the longer form scrolls past it. */}
        <IllustrationPanel
          illustration="pizzaMaker"
          title="Your dashboard is ready the moment you sign up"
          body="Verify your business, add your dishes, and open your kitchen for orders — all in one place."
          className="sticky top-6 hidden min-h-[calc(100vh-var(--header-h)-3.5rem)] lg:flex"
        />
      </main>
    </div>
  );
}
