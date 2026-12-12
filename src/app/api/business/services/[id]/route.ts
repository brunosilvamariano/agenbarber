import { endpoint } from "@/server/http/endpoint.mjs";
import { saveService } from "@/server/services/business/services.mjs";
import type { EndpointContext } from "@/server/http/context";
export const PUT = endpoint(
  async ({ user, body, params }: EndpointContext) =>
    await saveService(user, body, Number(params.id)),
  { auth: true, role: "owner" },
);
