import { endpoint } from "@/server/http/endpoint.mjs";
import { saveSettings } from "@/server/services/settings.mjs";
export const PUT = endpoint(
  async ({
    body,
    user,
  }: {
    body: Record<string, unknown>;
    user: { id: number };
  }) => {
    await saveSettings(body, user);
    return { ok: true };
  },
  { auth: true, role: "admin" },
);
