import { endpoint } from "@/server/http/endpoint.mjs";
import { saveBlock } from "@/server/services/business/blocks.mjs";
import type { EndpointContext } from "@/server/http/context";
export const POST = endpoint(
  async ({ user, body }: EndpointContext) => await saveBlock(user, body),
  { auth: true, role: "owner" },
);
