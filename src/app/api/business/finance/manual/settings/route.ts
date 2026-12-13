import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import { saveManualPixSettings } from "@/server/services/customer/manual-payments.mjs";
export const PUT = endpoint(
  async ({ user, body }: EndpointContext) =>
    await saveManualPixSettings(user, body),
  { auth: true, role: "owner" },
);
