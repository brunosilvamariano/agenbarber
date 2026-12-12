import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import { upgradeWalletConnection } from "@/server/services/payment-activation.mjs";
export const POST = endpoint(
  async ({ user, params, body }: EndpointContext) =>
    await upgradeWalletConnection(user, Number(params.shopId), body),
  { auth: true, role: "admin" },
);
