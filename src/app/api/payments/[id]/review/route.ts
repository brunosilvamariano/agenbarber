import { endpoint } from "@/server/http/endpoint.mjs";
import { reviewPayment } from "@/server/services/subscriptions.mjs";
export const POST = endpoint(
  async ({
    params,
    body,
    user,
  }: {
    params: { id: string };
    body: { decision: string };
    user: { id: number };
  }) => await reviewPayment(params.id, body.decision, user),
  { auth: true, role: "admin" },
);
