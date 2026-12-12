import { getUser } from "@/server/auth/session.mjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { shopFor } from "@/server/services/subscriptions.mjs";
import { dashboardPath } from "@/lib/routes";
export default async function Home() {
  const store = await cookies();
  const user = await getUser(
    new Request("http://internal", { headers: { cookie: store.toString() } }),
  );
  redirect(
    user ? dashboardPath(user.role, (await shopFor(user.id))?.slug) : "/entrar",
  );
}
