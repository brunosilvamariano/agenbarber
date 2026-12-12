import { endpoint } from "@/server/http/endpoint.mjs";
import { requireCustomer } from "@/server/auth/customer-session.mjs";
import type { EndpointContext } from "@/server/http/context";
import { claimBooking } from "@/server/services/customer/accounts.mjs";
export const POST = endpoint(
  async ({ request, params, body }: EndpointContext) =>
    await claimBooking(
      params.slug,
      await requireCustomer(request, params.slug),
      body.token,
    ),
);
