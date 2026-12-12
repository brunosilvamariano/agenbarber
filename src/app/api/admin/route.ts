import { endpoint } from "@/server/http/endpoint.mjs";
import { getAdminDashboard } from "@/server/services/subscriptions.mjs";
export const dynamic = "force-dynamic";
export const GET = endpoint(async () => await getAdminDashboard(), {
  auth: true,
  role: "admin",
});
