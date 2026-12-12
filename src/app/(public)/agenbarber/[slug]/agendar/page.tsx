import { notFound } from "next/navigation";
import { publicCatalog } from "@/server/services/public-booking.mjs";
import { BookingPage } from "@/features/booking/components/booking-page";
import type { BookingCatalog } from "@/types/booking";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  try {
    const catalog = await publicCatalog(slug);
    return {
      title: `Agende seu horário · ${catalog.shop.name}`,
      robots: { index: false, follow: false },
    };
  } catch {
    return { title: "Agendamento online · agenbarber" };
  }
}
export default async function Page({ params }: Props) {
  const { slug } = await params;
  let catalog: BookingCatalog;
  try {
    catalog = await publicCatalog(slug);
  } catch (error) {
    if ((error as { status?: number }).status === 404) notFound();
    throw error;
  }
  return <BookingPage initialCatalog={catalog} />;
}
