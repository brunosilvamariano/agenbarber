import { endpoint } from "@/server/http/endpoint.mjs";
import { setupAdmin } from "@/server/services/accounts.mjs";
export const POST = endpoint(
  async ({ body }: { body: Record<string, unknown> }) => {
    await setupAdmin(body);
    return { ok: true };
  },
  { throttle: true },
);
