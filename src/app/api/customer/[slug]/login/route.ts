import { endpoint } from "@/server/http/endpoint.mjs";
import { loginCustomer } from "@/server/services/customer/accounts.mjs";
import { customerCookie } from "@/server/auth/customer-session.mjs";
import type { EndpointContext } from "@/server/http/context";
export const POST = endpoint(async ({ params, body }: EndpointContext) =>
  Response.json(
    { ok: true },
    {
      headers: {
        "Set-Cookie": customerCookie(await loginCustomer(params.slug, body)),
        "Cache-Control": "no-store",
      },
    },
  ),
);
