import { endpoint } from "@/server/http/endpoint.mjs";
import { recoverPaymentActivation } from "@/server/services/payment-activation.mjs";
import type { EndpointContext } from "@/server/http/context";
export const POST = endpoint(
  async ({ user, body, params }: EndpointContext) =>
    await recoverPaymentActivation(user, Number(params.shopId), body),
  { auth: true, role: "admin" },
);
