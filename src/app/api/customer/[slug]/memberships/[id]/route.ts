import { endpoint } from "@/server/http/endpoint.mjs";
import { requireCustomer } from "@/server/auth/customer-session.mjs";
import type { EndpointContext } from "@/server/http/context";
import {
  cancelMembership,
  reconcileMembership,
} from "@/server/services/customer/payments.mjs";
export const DELETE = endpoint(
  async ({ request, params }: EndpointContext) =>
    await cancelMembership(
      params.slug,
      await requireCustomer(request, params.slug),
      params.id,
    ),
);
export const POST = endpoint(
  async ({ request, params }: EndpointContext) =>
    await reconcileMembership(
      params.slug,
      await requireCustomer(request, params.slug),
      params.id,
    ),
);
