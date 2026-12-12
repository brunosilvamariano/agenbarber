import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import { transferSecuritySettings } from "@/server/services/transfer-security.mjs";
export const GET = endpoint(
  async ({ user }: EndpointContext) => await transferSecuritySettings(user),
  { auth: true, role: "admin" },
);
export const POST = endpoint(
  async ({ user }: EndpointContext) =>
    await transferSecuritySettings(user, true),
  { auth: true, role: "admin" },
);
