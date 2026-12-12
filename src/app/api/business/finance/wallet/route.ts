import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import { walletOverview } from "@/server/services/business/wallet.mjs";
export const GET = endpoint(
  async ({ user }: EndpointContext) => await walletOverview(user),
  { auth: true, role: "owner" },
);
