import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import {
  listCustomerPlans,
  saveCustomerPlan,
} from "@/server/services/customer/plans.mjs";
export const GET = endpoint(
  async ({ user }: EndpointContext) => await listCustomerPlans(user),
  { auth: true, role: "owner" },
);
export const POST = endpoint(
  async ({ user, body }: EndpointContext) =>
    await saveCustomerPlan(user, body, undefined),
  { auth: true, role: "owner" },
);
