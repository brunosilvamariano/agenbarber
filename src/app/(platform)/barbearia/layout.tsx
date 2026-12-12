import { requirePageUser } from "@/server/auth/page-session";
export default async function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requirePageUser("owner");
  return children;
}
