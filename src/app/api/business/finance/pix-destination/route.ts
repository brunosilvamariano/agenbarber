import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import { savePixDestination } from "@/server/services/business/wallet.mjs";
export const PUT = endpoint(
  async ({ user, body }: EndpointContext) =>
    await savePixDestination(user, body),
  { auth: true, role: "owner" },
);
