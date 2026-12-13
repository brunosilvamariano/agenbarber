import { endpoint } from "@/server/http/endpoint.mjs";
import { requireCustomer } from "@/server/auth/customer-session.mjs";
import type { EndpointContext } from "@/server/http/context";
import { requestManualPlan } from "@/server/services/customer/manual-payments.mjs";
export const POST = endpoint(
  async ({ request, params, body }: EndpointContext) =>
    await requestManualPlan(
      params.slug,
      await requireCustomer(request, params.slug),
      body,
    ),
);
