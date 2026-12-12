import { endpoint } from "@/server/http/endpoint.mjs";
import {
  platformPaymentSettings,
  configurePaymentPlatform,
} from "@/server/services/payment-activation.mjs";
import type { EndpointContext } from "@/server/http/context";
export const GET = endpoint(
  async ({ user }: EndpointContext) => await platformPaymentSettings(user),
  { auth: true, role: "admin" },
);
export const PUT = endpoint(
  async ({ user, body }: EndpointContext) =>
    await configurePaymentPlatform(user, body),
  { auth: true, role: "admin" },
);
