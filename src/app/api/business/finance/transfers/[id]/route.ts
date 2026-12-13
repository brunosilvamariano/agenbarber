import { onlinePaymentsPaused } from "@/server/domain/manual-mode.mjs";
import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import { refreshTransfer } from "@/server/services/business/wallet.mjs";
export const POST = endpoint(async () => onlinePaymentsPaused(), {
  auth: true,
  role: "owner",
});
export const GET = endpoint(
  async ({ user, params }: EndpointContext) =>
    await refreshTransfer(user, params.id),
  { auth: true, role: "owner" },
);
