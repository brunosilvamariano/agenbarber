import { endpoint } from "@/server/http/endpoint.mjs";
import {
  listAppointments,
  saveAppointment,
} from "@/server/services/business/appointments.mjs";
import type { EndpointContext } from "@/server/http/context";
export const GET = endpoint(
  async ({ user, request }: EndpointContext) =>
    await listAppointments(
      user,
      Object.fromEntries(new URL(request.url).searchParams),
    ),
  { auth: true, role: "owner" },
);
export const POST = endpoint(
  async ({ user, body }: EndpointContext) => await saveAppointment(user, body),
  { auth: true, role: "owner" },
);
