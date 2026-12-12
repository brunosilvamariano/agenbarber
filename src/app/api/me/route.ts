import { endpoint } from "@/server/http/endpoint.mjs";
import { getAccount } from "@/server/services/subscriptions.mjs";
export const dynamic = "force-dynamic";
export const GET = endpoint(
  async ({ user }: { user: { id: number } }) => await getAccount(user),
  { auth: true },
);
