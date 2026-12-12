import { requirePageUser } from "@/server/auth/page-session";
import { shopFor } from "@/server/services/subscriptions.mjs";
import { dashboardPath } from "@/lib/routes";
import { redirect } from "next/navigation";
export default async function Page() {
  const user = await requirePageUser("owner");
  redirect(
    dashboardPath(user.role, (await shopFor(user.id))?.slug, "payments"),
  );
}
