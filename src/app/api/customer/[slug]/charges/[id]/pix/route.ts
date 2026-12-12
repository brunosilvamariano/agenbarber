import { endpoint } from "@/server/http/endpoint.mjs";
import { requireCustomer } from "@/server/auth/customer-session.mjs";
import type { EndpointContext } from "@/server/http/context";
import { chargePix } from "@/server/services/customer/payments.mjs";
export const GET = endpoint(
  async ({ request, params }: EndpointContext) =>
    await chargePix(
      params.slug,
      await requireCustomer(request, params.slug),
      params.id,
    ),
);
