import { HttpError, fail } from "./errors.mjs";
import { requireUser } from "../auth/session.mjs";
import { assertRequestOrigin } from "./origin.mjs";
import { createHash } from "node:crypto";
import { transaction } from "../database/connection.mjs";

export function endpoint(handler, options = {}) {
  return async (request, context) => {
    try {
      assertRequestOrigin(request);
      const user = options.auth
        ? await requireUser(request, options.role)
        : null;
      let body = {};
      if (!["GET", "HEAD"].includes(request.method)) {
        const raw = await request.text();
        if (Buffer.byteLength(raw) > (options.bodyLimit || 20000))
          fail(413, "Dados enviados excedem o limite.");
        try {
          body = raw ? JSON.parse(raw) : {};
        } catch {
          fail(400, "Dados inválidos.");
        }
        if (!body || typeof body !== "object" || Array.isArray(body))
          fail(400, "Dados inválidos.");
      }
      if (options.throttle) {
        // Login is limited by normalized account, without trusting arbitrary forwarded IP headers.
        const account = `${new URL(request.url).pathname}:${String(
          body.email || "",
        )
          .trim()
          .toLowerCase()}`;
        const key = createHash("sha256").update(account).digest("hex");
        const now = Date.now();
        const count = await transaction(async (db) => {
          await db.prepare("DELETE FROM auth_limits WHERE until<?").run(now);
          await db
            .prepare(
              "INSERT INTO auth_limits(key,count,until) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=auth_limits.count+1",
            )
            .run(key, now + 15 * 60e3);
          return (
            await db
              .prepare("SELECT count FROM auth_limits WHERE key=?")
              .get(key)
          ).count;
        }, `auth:${key}`);
        if (count > 15) fail(429, "Muitas tentativas. Aguarde 15 minutos.");
      }
      const params = context?.params ? await context.params : {};
      const result = await handler({ request, body, user, params });
      if (result instanceof Response) return result;
      return Response.json(result ?? { ok: true }, {
        headers: { "Cache-Control": "no-store" },
      });
    } catch (error) {
      if (!(error instanceof HttpError)) console.error(error);
      return Response.json(
        {
          error:
            error instanceof HttpError
              ? error.message
              : "Não foi possível concluir a operação.",
        },
        {
          status: error instanceof HttpError ? error.status : 500,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }
  };
}
