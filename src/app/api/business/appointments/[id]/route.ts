import { endpoint } from "@/server/http/endpoint.mjs";
import {
  saveAppointment,
  changeAppointmentStatus,
} from "@/server/services/business/appointments.mjs";
import type { EndpointContext } from "@/server/http/context";
export const PUT = endpoint(
  async ({ user, body, params }: EndpointContext) =>
    await saveAppointment(user, body, Number(params.id)),
  { auth: true, role: "owner" },
);
export const PATCH = endpoint(
  async ({ user, body, params }: EndpointContext) =>
    await changeAppointmentStatus(user, Number(params.id), body),
  { auth: true, role: "owner" },
);
