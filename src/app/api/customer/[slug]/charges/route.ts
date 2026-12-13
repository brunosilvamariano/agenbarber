import { endpoint } from "@/server/http/endpoint.mjs";
import { requireCustomer } from "@/server/auth/customer-session.mjs";
import type { EndpointContext } from "@/server/http/context";
import { requestAppointmentPayment } from "@/server/services/customer/manual-payments.mjs";
export const POST = endpoint(
  async ({ request, params, body }: EndpointContext) =>
    await requestAppointmentPayment(
      params.slug,
      await requireCustomer(request, params.slug),
      body,
    ),
);
