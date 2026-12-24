import { notFound } from "next/navigation";
import { PartnerDashboard } from "@/components/partner/PartnerDashboard";
import { restaurantRepository } from "@/lib/data";
import { PARTNER_PROFILE } from "@/lib/data/partner";

export const metadata = {
  title: "Partner dashboard · Grub Box",
};

export default async function PartnerDashboardPage() {
  // The kitchen edits its own customer listing, so read it from the same
  // place the customer pages do.
  const restaurant = await restaurantRepository.bySlug(PARTNER_PROFILE.slug);
  if (!restaurant) notFound();

  return (
    <PartnerDashboard
      listing={{
        slug: restaurant.slug,
        name: restaurant.name,
        minimumOrder: restaurant.minimumOrder,
      }}
    />
  );
}
