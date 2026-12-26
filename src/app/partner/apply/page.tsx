import { PartnerAuthHeader } from "@/components/partner/PartnerAuthHeader";
import { AppFooter } from "@/components/layout/SiteFooter";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { PartnerApplicationForm } from "@/components/partner/PartnerApplicationForm";

export const metadata = {
  title: "Sign up your restaurant · Grub Box",
};

export default function PartnerSignupPage() {
  return (
    <>
      <PartnerAuthHeader action="signin" />

      <div className="mx-auto w-full max-w-focus px-6 pt-page-top">
        <Breadcrumbs
          trail={[
            { label: "Home", href: "/" },
            { label: "For restaurants", href: "/partner" },
            { label: "Sign up" },
          ]}
        />
      </div>

      <main className="flex w-full flex-1 flex-col items-center">
        <PartnerApplicationForm />
      </main>

      <AppFooter />
    </>
  );
}
