import { notFound } from "next/navigation";
import { publicCatalog } from "@/server/services/public-booking.mjs";
import { CustomerArea } from "@/features/customer/components/customer-area";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Sua área de cliente · agenbarber",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ reserva?: string }>;
}) {
  const { slug } = await params;
  let catalog;
  try {
    catalog = await publicCatalog(slug);
  } catch (error) {
    if ((error as { status?: number }).status === 404) notFound();
    throw error;
  }
  const token = (await searchParams).reserva || "";
  return (
    <CustomerArea
      shop={catalog.shop}
      claimToken={/^[A-Za-z0-9_-]{43}$/.test(token) ? token : ""}
    />
  );
}
