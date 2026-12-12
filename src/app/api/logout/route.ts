import { endpoint } from "@/server/http/endpoint.mjs";
import { destroySession, sessionCookie } from "@/server/auth/session.mjs";
export const POST = endpoint(
  async ({ request }: { request: Request }) => {
    await destroySession(request);
    return Response.json(
      { ok: true },
      { headers: { "Set-Cookie": sessionCookie("", true) } },
    );
  },
  { auth: true },
);
