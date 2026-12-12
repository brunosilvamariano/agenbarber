import { endpoint } from "@/server/http/endpoint.mjs";
import { reminderSummary } from "@/server/services/business/reminders.mjs";
import type { EndpointContext } from "@/server/http/context";

export const GET = endpoint(
  async ({ user }: EndpointContext) => await reminderSummary(user),
  { auth: true, role: "owner" },
);
