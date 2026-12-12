import { endpoint } from "@/server/http/endpoint.mjs";
import { registerShop } from "@/server/services/accounts.mjs";
import {
  normalizeLogo,
  LOGO_REQUEST_LIMIT,
} from "@/server/services/shop-logo.mjs";
export const POST = endpoint(
  async ({ body }: { body: Record<string, unknown> }) => {
    const logo = await normalizeLogo(body.logo);
    await registerShop(body, logo);
    return { ok: true };
  },
  { throttle: true, bodyLimit: LOGO_REQUEST_LIMIT },
);
