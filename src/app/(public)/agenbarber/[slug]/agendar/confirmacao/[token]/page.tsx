import { notFound } from "next/navigation";
import { publicReceipt } from "@/server/services/public-booking.mjs";
import { BookingConfirmation } from "@/features/booking/components/booking-confirmation";
import type { BookingReceipt } from "@/types/booking";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Seu agendamento · agenbarber",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string; token: string }>;
}) {
  const { slug, token } = await params;
  let receipt: BookingReceipt;
  try {
    receipt = await publicReceipt(slug, token);
  } catch (error) {
    if ((error as { status?: number }).status === 404) notFound();
    throw error;
  }
  return <BookingConfirmation receipt={receipt} token={token} />;
}
