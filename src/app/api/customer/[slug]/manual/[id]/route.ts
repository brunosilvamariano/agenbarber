import { endpoint } from "@/server/http/endpoint.mjs";
import { requireCustomer } from "@/server/auth/customer-session.mjs";
import type { EndpointContext } from "@/server/http/context";
import {
  manualPaymentDetails,
  reportManualReceipt,
} from "@/server/services/customer/manual-payments.mjs";
export const GET = endpoint(
  async ({ request, params }: EndpointContext) =>
    await manualPaymentDetails(
      params.slug,
      await requireCustomer(request, params.slug),
      params.id,
    ),
);
export const PATCH = endpoint(
  async ({ request, params }: EndpointContext) =>
    await reportManualReceipt(
      params.slug,
      await requireCustomer(request, params.slug),
      params.id,
    ),
);
