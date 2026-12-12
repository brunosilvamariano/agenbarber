import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUser } from "./session.mjs";
import { shopFor } from "../services/subscriptions.mjs";
import { dashboardPath } from "@/lib/routes";

export async function requirePageUser(role?: string) {
  const cookieStore = await cookies();
  const user = await getUser(
    new Request("http://internal", {
      headers: { cookie: cookieStore.toString() },
    }),
  );
  if (!user) redirect("/entrar");
  if (role && user.role !== role)
    redirect(dashboardPath(user.role, (await shopFor(user.id))?.slug));
  return user;
}
