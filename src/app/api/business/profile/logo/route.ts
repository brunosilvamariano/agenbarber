import { endpoint } from "@/server/http/endpoint.mjs";
import { readLogo } from "@/server/services/business/profile.mjs";
import type { EndpointContext } from "@/server/http/context";
export const GET = endpoint(
  async ({ user }: EndpointContext) => await readLogo(user),
  {
    auth: true,
    role: "owner",
  },
);
