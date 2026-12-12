import { requirePageUser } from "@/server/auth/page-session";
import { shopFor } from "@/server/services/subscriptions.mjs";
import { brand } from "@/config/brand";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { BusinessProvider } from "@/features/business/components/business-provider";

async function currentShop(slug: string) {
  const user = await requirePageUser("owner");
  const shop = await shopFor(user.id);
  if (!shop || shop.slug !== slug) notFound();
  return shop;
}
type Props = { params: Promise<{ slug: string }>; children: React.ReactNode };
export async function generateMetadata({
  params,
}: Omit<Props, "children">): Promise<Metadata> {
  const shop = await currentShop((await params).slug);
  return {
    title: `${brand.name} · ${shop.name}`,
    robots: { index: false, follow: false },
  };
}
export default async function WorkspaceLayout({ params, children }: Props) {
  await currentShop((await params).slug);
  return <BusinessProvider>{children}</BusinessProvider>;
}
