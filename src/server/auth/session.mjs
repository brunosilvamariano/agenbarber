import { createHash, randomBytes } from "node:crypto";
import { database } from "../database/connection.mjs";
import { fail } from "../http/errors.mjs";

const digest = (value) => createHash("sha256").update(value).digest("hex");
const tokenFrom = (request) =>
  request.headers
    .get("cookie")
    ?.split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith("session="))
    ?.slice(8) || "";
export async function getUser(request) {
  return await database()
    .prepare(
      "SELECT u.id,u.name,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?",
    )
    .get(digest(tokenFrom(request)), Date.now());
}
export async function requireUser(request, role) {
  const user = await getUser(request);
  if (!user) fail(401, "Entre para continuar.");
  if (role && user.role !== role)
    fail(403, "Você não tem permissão para acessar esta área.");
  return user;
}
export async function createSession(userId) {
  const db = database();
  await db.prepare("DELETE FROM sessions WHERE expires < ?").run(Date.now());
  const raw = randomBytes(32).toString("hex");
  await db
    .prepare("INSERT INTO sessions VALUES(?,?,?)")
    .run(digest(raw), userId, Date.now() + 7 * 86400e3);
  return raw;
}
export async function destroySession(request) {
  await database()
    .prepare("DELETE FROM sessions WHERE token=?")
    .run(digest(tokenFrom(request)));
}
export function sessionCookie(value, clear = false) {
  const secure =
    process.env.COOKIE_SECURE === "true" ||
    (process.env.NODE_ENV === "production" &&
      process.env.COOKIE_SECURE !== "false");
  return `session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${clear ? 0 : 604800}${secure ? "; Secure" : ""}`;
}
