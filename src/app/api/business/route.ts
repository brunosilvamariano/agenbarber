import { endpoint } from "@/server/http/endpoint.mjs";
import { businessCatalog } from "@/server/services/business/catalog.mjs";
import type { EndpointContext } from "@/server/http/context";
export const dynamic = "force-dynamic";
export const GET = endpoint(
  async ({ user }: EndpointContext) => await businessCatalog(user),
  { auth: true, role: "owner" },
);
