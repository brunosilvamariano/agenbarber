import { endpoint } from "@/server/http/endpoint.mjs";
import {
  listServices,
  saveService,
} from "@/server/services/business/services.mjs";
import type { EndpointContext } from "@/server/http/context";
export const GET = endpoint(
  async ({ user }: EndpointContext) => await listServices(user),
  {
    auth: true,
    role: "owner",
  },
);
export const POST = endpoint(
  async ({ user, body }: EndpointContext) => await saveService(user, body),
  { auth: true, role: "owner" },
);
