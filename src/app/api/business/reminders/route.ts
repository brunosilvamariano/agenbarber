import { endpoint } from "@/server/http/endpoint.mjs";
import { listReminders } from "@/server/services/business/reminders.mjs";
import type { EndpointContext } from "@/server/http/context";

export const GET = endpoint(
  async ({ user, request }: EndpointContext) =>
    await listReminders(
      user,
      Object.fromEntries(new URL(request.url).searchParams),
    ),
  { auth: true, role: "owner" },
);
