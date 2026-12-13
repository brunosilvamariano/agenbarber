import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import { manualFinance } from "@/server/services/customer/manual-payments.mjs";
export const GET = endpoint(
  async ({ user }: EndpointContext) => await manualFinance(user),
  {
    auth: true,
    role: "owner",
  },
);
