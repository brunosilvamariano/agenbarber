import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import { reviewManualPayment } from "@/server/services/customer/manual-payments.mjs";
export const PATCH = endpoint(
  async ({ user, params, body }: EndpointContext) =>
    await reviewManualPayment(user, params.id, body),
  { auth: true, role: "owner" },
);
