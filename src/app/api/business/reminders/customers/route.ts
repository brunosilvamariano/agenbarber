import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import {
  customerReminders,
  saveReminderSettings,
  handleCustomerReminder,
} from "@/server/services/business/customer-reminders.mjs";
const options = { auth: true, role: "owner" } as const;
export const GET = endpoint(
  async ({ user }: EndpointContext) => await customerReminders(user),
  options,
);
export const PUT = endpoint(
  async ({ user, body }: EndpointContext) =>
    await saveReminderSettings(user, body),
  options,
);
export const PATCH = endpoint(
  async ({ user, body }: EndpointContext) =>
    await handleCustomerReminder(user, body),
  options,
);
