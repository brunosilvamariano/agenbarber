import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import { prepareTransfer } from "@/server/services/business/wallet.mjs";
export const POST = endpoint(
  async ({ user, body }: EndpointContext) => await prepareTransfer(user, body),
  { auth: true, role: "owner" },
);
