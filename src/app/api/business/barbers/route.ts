import { endpoint } from "@/server/http/endpoint.mjs";
import {
  listBarbers,
  saveBarber,
} from "@/server/services/business/barbers.mjs";
import type { EndpointContext } from "@/server/http/context";
export const GET = endpoint(
  async ({ user }: EndpointContext) => await listBarbers(user),
  {
    auth: true,
    role: "owner",
  },
);
export const POST = endpoint(
  async ({ user, body }: EndpointContext) => await saveBarber(user, body),
  { auth: true, role: "owner" },
);
