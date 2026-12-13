import { onlinePaymentsPaused } from "@/server/domain/manual-mode.mjs";
import { endpoint } from "@/server/http/endpoint.mjs";
export const POST = endpoint(async () => onlinePaymentsPaused(), {
  auth: true,
  role: "owner",
});
