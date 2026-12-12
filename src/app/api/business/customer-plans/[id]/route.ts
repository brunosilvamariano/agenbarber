import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import { saveCustomerPlan } from "@/server/services/customer/plans.mjs";
export const PUT = endpoint(
  async ({ user, body, params }: EndpointContext) =>
    await saveCustomerPlan(user, body, Number(params.id)),
  { auth: true, role: "owner" },
);
