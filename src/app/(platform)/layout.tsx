import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requirePageUser } from "@/server/auth/page-session";
import { PlatformProvider } from "@/components/providers/platform-provider";
export default async function PlatformLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requirePageUser();
  return (
    <PlatformProvider>
      <DashboardShell>{children}</DashboardShell>
    </PlatformProvider>
  );
}
