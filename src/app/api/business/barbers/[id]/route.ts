import { endpoint } from "@/server/http/endpoint.mjs";
import { saveBarber } from "@/server/services/business/barbers.mjs";
import type { EndpointContext } from "@/server/http/context";
export const PUT = endpoint(
  async ({ user, body, params }: EndpointContext) =>
    await saveBarber(user, body, Number(params.id)),
  { auth: true, role: "owner" },
);
