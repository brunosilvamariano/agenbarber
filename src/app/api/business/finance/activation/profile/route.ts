import { endpoint } from "@/server/http/endpoint.mjs";
import { updateActivationProfile } from "@/server/services/payment-activation.mjs";
import type { EndpointContext } from "@/server/http/context";
export const PUT = endpoint(
  async ({ user, body }: EndpointContext) =>
    await updateActivationProfile(user, body),
  { auth: true, role: "owner" },
);
