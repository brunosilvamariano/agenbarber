import { endpoint } from "@/server/http/endpoint.mjs";
import { requireCustomer } from "@/server/auth/customer-session.mjs";
import type { EndpointContext } from "@/server/http/context";
import { reconcileCharge } from "@/server/services/customer/payments.mjs";
export const POST = endpoint(
  async ({ request, params }: EndpointContext) =>
    await reconcileCharge(
      params.slug,
      await requireCustomer(request, params.slug),
      params.id,
    ),
);
