import { endpoint } from "@/server/http/endpoint.mjs";
import {
  paymentActivation,
  saveActivationDraft,
  submitPaymentActivation,
} from "@/server/services/payment-activation.mjs";
import type { EndpointContext } from "@/server/http/context";
export const GET = endpoint(
  async ({ user }: EndpointContext) => await paymentActivation(user),
  { auth: true, role: "owner" },
);
export const PUT = endpoint(
  async ({ user, body }: EndpointContext) =>
    await saveActivationDraft(user, body),
  { auth: true, role: "owner" },
);
export const POST = endpoint(
  async ({ user, body }: EndpointContext) =>
    await submitPaymentActivation(user, body),
  { auth: true, role: "owner" },
);
