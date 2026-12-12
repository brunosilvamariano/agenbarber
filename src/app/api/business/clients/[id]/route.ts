import { endpoint } from "@/server/http/endpoint.mjs";
import {
  saveClient,
  clientHistory,
} from "@/server/services/business/clients.mjs";
import type { EndpointContext } from "@/server/http/context";
export const GET = endpoint(
  async ({ user, params }: EndpointContext) =>
    await clientHistory(user, Number(params.id)),
  { auth: true, role: "owner" },
);
export const PUT = endpoint(
  async ({ user, body, params }: EndpointContext) =>
    await saveClient(user, body, Number(params.id)),
  { auth: true, role: "owner" },
);
