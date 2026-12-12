import { endpoint } from "@/server/http/endpoint.mjs";
import { notifyPayment } from "@/server/services/subscriptions.mjs";
export const POST = endpoint(
  async ({
    body,
    user,
  }: {
    body: Record<string, unknown>;
    user: { id: number };
  }) => {
    await notifyPayment(body, user);
    return { ok: true };
  },
  { auth: true },
);
