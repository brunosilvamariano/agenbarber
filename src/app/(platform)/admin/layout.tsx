import { requirePageUser } from "@/server/auth/page-session";
import { brand } from "@/config/brand";
export const metadata = {
  title: `${brand.name} · Administração`,
  robots: { index: false, follow: false },
};
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requirePageUser("admin");
  return children;
}
