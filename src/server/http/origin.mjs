import { fail } from "./errors.mjs";
import { applicationUrl } from "../config/environment.mjs";

const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Validate browser writes against the public origin, rather than Next's bind address. */
export function assertRequestOrigin(
  request,
  {
    appUrl = process.env.APP_URL,
    development = process.env.NODE_ENV === "development",
  } = {},
) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return;
  const origin = request.headers.get("origin");
  // Server-to-server clients do not necessarily send an Origin header.
  if (!origin) return;

  const requestUrl = new URL(request.url);
  // Next can normalize request.url to 127.0.0.1 while the browser uses localhost.
  // Use the actual Host header for the local URL. Never trust forwarded headers.
  const target = new URL(
    `${requestUrl.protocol}//${request.headers.get("host") || requestUrl.host}`,
  );
  const localDevelopment = development && loopbackHosts.has(target.hostname);
  const expected =
    localDevelopment || !appUrl
      ? target.origin
      : applicationUrl({ APP_URL: appUrl }).origin;

  if (origin !== expected) fail(403, "Origem inválida.");
}
