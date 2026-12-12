import { endpoint } from "@/server/http/endpoint.mjs";
import {
  getCustomer,
  destroyCustomerSession,
  customerCookie,
} from "@/server/auth/customer-session.mjs";
import type { EndpointContext } from "@/server/http/context";
export const GET = endpoint(async ({ request, params }: EndpointContext) => ({
  account: await getCustomer(request, params.slug),
}));
export const DELETE = endpoint(async ({ request, params }: EndpointContext) => {
  await destroyCustomerSession(request, params.slug);
  return Response.json(
    { ok: true },
    {
      headers: {
        "Set-Cookie": customerCookie("", true),
        "Cache-Control": "no-store",
      },
    },
  );
});
