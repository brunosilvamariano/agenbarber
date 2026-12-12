import { endpoint } from "@/server/http/endpoint.mjs";
import { refreshPaymentActivation } from "@/server/services/payment-activation.mjs";
import type { EndpointContext } from "@/server/http/context";
export const POST = endpoint(
  async ({ user }: EndpointContext) => await refreshPaymentActivation(user),
  { auth: true, role: "owner" },
);
