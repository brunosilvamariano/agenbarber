import { endpoint } from "@/server/http/endpoint.mjs";
import { removeBlock } from "@/server/services/business/blocks.mjs";
import type { EndpointContext } from "@/server/http/context";
export const DELETE = endpoint(
  async ({ user, params, body }: EndpointContext) =>
    await removeBlock(user, Number(params.id), String(body.scope || "single")),
  { auth: true, role: "owner" },
);
