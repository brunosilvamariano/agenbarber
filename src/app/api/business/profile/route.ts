import { endpoint } from "@/server/http/endpoint.mjs";
import { saveProfile } from "@/server/services/business/profile.mjs";
import { LOGO_REQUEST_LIMIT } from "@/server/services/shop-logo.mjs";
import type { EndpointContext } from "@/server/http/context";
export const PUT = endpoint(
  async ({ user, body }: EndpointContext) => await saveProfile(user, body),
  {
    auth: true,
    role: "owner",
    bodyLimit: LOGO_REQUEST_LIMIT,
  },
);
