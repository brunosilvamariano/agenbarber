import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import { shopFinance } from "@/server/services/customer/payments.mjs";
export const GET = endpoint(
  async ({ user }: EndpointContext) => await shopFinance(user),
  {
    auth: true,
    role: "owner",
  },
);
