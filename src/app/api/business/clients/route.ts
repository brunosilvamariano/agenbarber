import { endpoint } from "@/server/http/endpoint.mjs";
import {
  listClients,
  saveClient,
} from "@/server/services/business/clients.mjs";
import type { EndpointContext } from "@/server/http/context";
export const GET = endpoint(
  async ({ user }: EndpointContext) => await listClients(user),
  {
    auth: true,
    role: "owner",
  },
);
export const POST = endpoint(
  async ({ user, body }: EndpointContext) => await saveClient(user, body),
  { auth: true, role: "owner" },
);
