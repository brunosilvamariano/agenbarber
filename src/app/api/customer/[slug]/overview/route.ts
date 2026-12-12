import { endpoint } from "@/server/http/endpoint.mjs";
import { requireCustomer } from "@/server/auth/customer-session.mjs";
import type { EndpointContext } from "@/server/http/context";
import { customerOverview } from "@/server/services/customer/overview.mjs";
export const GET = endpoint(
  async ({ request, params }: EndpointContext) =>
    await customerOverview(
      params.slug,
      await requireCustomer(request, params.slug),
    ),
);
