import { endpoint } from "@/server/http/endpoint.mjs";
import { updateShopStatus } from "@/server/services/subscriptions.mjs";
export const POST = endpoint(
  async ({
    params,
    body,
    user,
  }: {
    params: { id: string };
    body: { status: string };
    user: { id: number };
  }) => {
    await updateShopStatus(params.id, body.status, user);
    return { ok: true };
  },
  { auth: true, role: "admin" },
);
