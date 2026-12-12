import { endpoint } from "@/server/http/endpoint.mjs";
import { updateReminder } from "@/server/services/business/reminders.mjs";
import type { EndpointContext } from "@/server/http/context";

export const PATCH = endpoint(
  async ({ user, body, params }: EndpointContext) =>
    await updateReminder(user, Number(params.id), body),
  { auth: true, role: "owner" },
);
