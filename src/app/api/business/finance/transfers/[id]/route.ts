import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import {
  confirmTransfer,
  refreshTransfer,
} from "@/server/services/business/wallet.mjs";
export const POST = endpoint(
  async ({ user, params, body }: EndpointContext) =>
    await confirmTransfer(user, params.id, body),
  { auth: true, role: "owner" },
);
export const GET = endpoint(
  async ({ user, params }: EndpointContext) =>
    await refreshTransfer(user, params.id),
  { auth: true, role: "owner" },
);
