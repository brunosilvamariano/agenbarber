import { endpoint } from "@/server/http/endpoint.mjs";
import { availability } from "@/server/services/business/appointments.mjs";
import type { EndpointContext } from "@/server/http/context";
export const GET = endpoint(
  async ({ user, request }: EndpointContext) =>
    await availability(
      user,
      Object.fromEntries(new URL(request.url).searchParams),
    ),
  { auth: true, role: "owner" },
);
