import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import { connectPayments } from "@/server/services/customer/payments.mjs";
export const PUT = endpoint(
  async ({ user, body }: EndpointContext) => await connectPayments(user, body),
  { auth: true, role: "owner" },
);
