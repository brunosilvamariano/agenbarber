import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import { recordVisitPayment } from "@/server/services/customer/manual-payments.mjs";
export const POST = endpoint(
  async ({ user, params, body }: EndpointContext) =>
    await recordVisitPayment(user, Number(params.id), body),
  { auth: true, role: "owner" },
);
