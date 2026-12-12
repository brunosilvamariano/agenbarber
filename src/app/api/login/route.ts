import { endpoint } from "@/server/http/endpoint.mjs";
import { login } from "@/server/services/accounts.mjs";
import { sessionCookie } from "@/server/auth/session.mjs";
export const POST = endpoint(
  async ({ body }: { body: Record<string, unknown> }) =>
    Response.json(
      { ok: true },
      {
        headers: {
          "Set-Cookie": sessionCookie(await login(body)),
          "Cache-Control": "no-store",
        },
      },
    ),
  { throttle: true },
);
